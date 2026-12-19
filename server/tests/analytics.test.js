const { app, request, connect, disconnect, clearDb, createUser, createService, bearer } = require('./helpers');
const Incident = require('../models/Incident');
const Deployment = require('../models/Deployment');
const HealthSnapshot = require('../models/HealthSnapshot');
const Maintenance = require('../models/Maintenance');
const analytics = require('../services/analyticsService');
const status = require('../services/statusService');

beforeAll(connect);
afterAll(disconnect);
afterEach(clearDb);

const HOUR = 3600000;
const MIN = 60000;

async function addIncident(service, { severity = 'SEV-3', minutes = null, ageHours = 1, status: st } = {}) {
  const createdAt = new Date(Date.now() - ageHours * HOUR);
  return Incident.create({
    title: `Incident ${Math.random()}`, service: service._id, severity, createdAt,
    status: st || (minutes === null ? 'Open' : 'Resolved'),
    resolvedAt: minutes === null ? null : new Date(createdAt.getTime() + minutes * MIN),
  });
}

describe('Dashboard statistics', () => {
  it('counts services by health and computes active incidents, deployments and average response time', async () => {
    const viewer = await createUser('viewer');
    const ok1 = await createService({ healthStatus: 'Operational', responseTime: 100 });
    await createService({ healthStatus: 'Operational', responseTime: 200 });
    const degraded = await createService({ healthStatus: 'Degraded', responseTime: 600 });
    await createService({ healthStatus: 'Down', responseTime: 0 });
    await createService({ healthStatus: 'Maintenance' });
    await addIncident(degraded); // active
    await addIncident(ok1, { minutes: 30 }); // resolved -> not active
    await Deployment.create({ service: ok1._id, version: '1', environment: 'Production', status: 'Successful' });
    await Deployment.create({ service: ok1._id, version: '2', environment: 'Production', status: 'Failed' });

    const res = await request(app).get('/api/dashboard/overview').set(bearer(viewer.token));
    expect(res.status).toBe(200);
    const d = res.body.data;
    expect(d).toMatchObject({ totalServices: 5, operational: 2, degraded: 1, down: 1, maintenance: 1, activeIncidents: 1, successfulDeployments: 1 });
    expect(d.averageResponseTime).toBe(300); // (100 + 200 + 600) / 3, Down and Maintenance excluded
    expect(d.simulated).toBe(true);
  });

  it('handles an empty database without errors', async () => {
    const viewer = await createUser('viewer');
    const res = await request(app).get('/api/dashboard/overview').set(bearer(viewer.token));
    expect(res.body.data.totalServices).toBe(0);
    expect(res.body.data.averageResponseTime).toBeNull();
    expect((await request(app).get('/api/dashboard/deployment-summary').set(bearer(viewer.token))).body.data.successRate).toBeNull();
  });

  it('includes active incident counts per service and recent incidents', async () => {
    const viewer = await createUser('viewer');
    const svc = await createService();
    await addIncident(svc);
    await addIncident(svc);
    const health = await request(app).get('/api/dashboard/service-health').set(bearer(viewer.token));
    expect(health.body.data.services[0].activeIncidentCount).toBe(2);
    const recent = await request(app).get('/api/dashboard/recent-incidents').set(bearer(viewer.token));
    expect(recent.body.data.incidents).toHaveLength(2);
  });
});

describe('Analytics calculations', () => {
  it('MTTR is the average of (resolvedAt - createdAt) for resolved incidents only', async () => {
    const viewer = await createUser('viewer');
    const svc = await createService();
    await addIncident(svc, { minutes: 60 });
    await addIncident(svc, { minutes: 120 });
    await addIncident(svc); // unresolved: must not affect MTTR
    const res = await request(app).get('/api/analytics/incidents').set(bearer(viewer.token));
    expect(res.body.data.mttrMinutes).toBe(90);
    expect(res.body.data.totalIncidents).toBe(3);
    expect(res.body.data.resolvedIncidents).toBe(2);
  });

  it('groups incidents by severity, service and month', async () => {
    const viewer = await createUser('viewer');
    const a = await createService({ name: 'Alpha' });
    const b = await createService({ name: 'Beta' });
    await addIncident(a, { severity: 'SEV-1' });
    await addIncident(a, { severity: 'SEV-1' });
    await addIncident(b, { severity: 'SEV-4' });
    const res = (await request(app).get('/api/analytics/incidents').set(bearer(viewer.token))).body.data;
    expect(res.bySeverity.find((s) => s.severity === 'SEV-1').count).toBe(2);
    expect(res.bySeverity.find((s) => s.severity === 'SEV-2').count).toBe(0);
    expect(res.mostAffectedServices[0]).toMatchObject({ name: 'Alpha', count: 2 });
    expect(res.byMonth).toHaveLength(6);
    expect(res.byMonth.reduce((n, m) => n + m.count, 0)).toBe(3);
  });

  it('returns null MTTR and zero counts when there are no incidents', async () => {
    const viewer = await createUser('viewer');
    const res = (await request(app).get('/api/analytics/incidents').set(bearer(viewer.token))).body.data;
    expect(res.mttrMinutes).toBeNull();
    expect(res.totalIncidents).toBe(0);
    expect(res.mostAffectedServices).toEqual([]);
  });

  it('deployment success rate = Successful / (Successful + Failed + Rolled Back)', async () => {
    const viewer = await createUser('viewer');
    const svc = await createService();
    const mk = (statusName) => Deployment.create({ service: svc._id, version: 'v', environment: 'Production', status: statusName });
    await Promise.all([mk('Successful'), mk('Successful'), mk('Successful'), mk('Failed'), mk('Rolled Back'), mk('Pending'), mk('Running')]);
    const res = (await request(app).get('/api/analytics/deployments').set(bearer(viewer.token))).body.data;
    expect(res.completed).toBe(5);
    expect(res.successRate).toBe(60); // 3 / 5, Pending and Running ignored
    expect(analytics.successRate(0, 0, 0)).toBeNull();
  });

  it('availability is computed from Down time and excludes Maintenance', async () => {
    const viewer = await createUser('viewer');
    const svc = await createService();
    const at = (hoursAgo) => new Date(Date.now() - hoursAgo * HOUR);
    await HealthSnapshot.insertMany([
      { service: svc._id, healthStatus: 'Operational', recordedAt: at(10) },
      { service: svc._id, healthStatus: 'Down', recordedAt: at(4) }, // down for 2h
      { service: svc._id, healthStatus: 'Operational', recordedAt: at(2) },
    ]);
    const res = (await request(app).get('/api/analytics/availability?days=7').set(bearer(viewer.token))).body.data;
    const row = res.services[0];
    expect(row.downtimeMinutes).toBeCloseTo(120, 0);
    expect(row.availability).toBeCloseTo(80, 1); // 1 - 2h/10h
    expect(res.simulated).toBe(true);
    expect(res.assumptions.length).toBeGreaterThan(0);

    // 4 hours of Maintenance removed from the window: 1 - 2/(10-4)
    await HealthSnapshot.deleteMany({});
    await HealthSnapshot.insertMany([
      { service: svc._id, healthStatus: 'Operational', recordedAt: at(10) },
      { service: svc._id, healthStatus: 'Maintenance', recordedAt: at(8) },
      { service: svc._id, healthStatus: 'Operational', recordedAt: at(4) },
      { service: svc._id, healthStatus: 'Down', recordedAt: at(3) },
      { service: svc._id, healthStatus: 'Operational', recordedAt: at(2) },
    ]);
    const res2 = (await request(app).get('/api/analytics/availability').set(bearer(viewer.token))).body.data;
    expect(res2.services[0].availability).toBeCloseTo(((6 - 1) / 6) * 100, 1);
  });

  it('availability is null (not 100%) for a service with no history', async () => {
    const viewer = await createUser('viewer');
    await createService();
    const res = (await request(app).get('/api/analytics/availability').set(bearer(viewer.token))).body.data;
    expect(res.services[0].availability).toBeNull();
  });

  it('overview combines the numbers', async () => {
    const viewer = await createUser('viewer');
    const svc = await createService();
    await addIncident(svc, { minutes: 45 });
    const res = await request(app).get('/api/analytics/overview').set(bearer(viewer.token));
    expect(res.status).toBe(200);
    expect(res.body.data.mttrMinutes).toBe(45);
    expect(res.body.data.deploymentSuccessRate).toBeNull();
  });
});

describe('Public status endpoint', () => {
  it('works without authentication and exposes no internal user data', async () => {
    const eng = await createUser('engineer');
    const svc = await createService({ name: 'Public API', maintainers: [eng.user._id], serviceUrl: 'http://internal.example' });
    const inc = await addIncident(svc);
    await Incident.findByIdAndUpdate(inc._id, { assignedTo: eng.user._id, rootCause: 'secret root cause' });

    const res = await request(app).get('/api/public/status'); // no token
    expect(res.status).toBe(200);
    expect(res.body.data.services).toHaveLength(1);
    expect(res.body.data.activeIncidents).toHaveLength(1);
    const raw = JSON.stringify(res.body);
    ['maintainers', 'assignedTo', 'rootCause', 'secret root cause', eng.user.email, 'internal.example', 'password'].forEach((s) => expect(raw).not.toContain(s));

    const incidents = await request(app).get('/api/public/incidents');
    expect(incidents.status).toBe(200);
    expect(JSON.stringify(incidents.body)).not.toContain('assignedTo');
  });

  it('hides non-public and archived services', async () => {
    await createService({ name: 'Visible' });
    await createService({ name: 'Private', isPublic: false });
    await createService({ name: 'Old', archived: true });
    const res = await request(app).get('/api/public/status');
    expect(res.body.data.services.map((s) => s.name)).toEqual(['Visible']);
  });

  it('computes the overall status from service health', () => {
    const mk = (...states) => states.map((s) => ({ status: s }));
    expect(status.overallStatus(mk('Operational', 'Operational')).code).toBe('operational');
    expect(status.overallStatus(mk('Operational', 'Degraded')).code).toBe('partial_outage');
    expect(status.overallStatus(mk('Operational', 'Operational', 'Operational', 'Down')).code).toBe('partial_outage');
    expect(status.overallStatus(mk('Down', 'Down', 'Operational')).code).toBe('major_outage');
    expect(status.overallStatus(mk('Operational', 'Maintenance')).code).toBe('maintenance');
  });

  it('shows upcoming maintenance and recently resolved incidents', async () => {
    const svc = await createService({ name: 'Storage' });
    await Maintenance.create({ title: 'Index rebuild', services: [svc._id], startsAt: new Date(Date.now() + HOUR), endsAt: new Date(Date.now() + 3 * HOUR) });
    await Maintenance.create({ title: 'Ancient', startsAt: new Date(Date.now() - 9 * HOUR), endsAt: new Date(Date.now() - 8 * HOUR) });
    await addIncident(svc, { minutes: 30, ageHours: 5 });
    const res = (await request(app).get('/api/public/status')).body.data;
    expect(res.maintenance.map((m) => m.title)).toEqual(['Index rebuild']);
    expect(res.maintenance[0].services).toEqual(['Storage']);
    expect(res.recentlyResolvedIncidents).toHaveLength(1);
    expect(res.activeIncidents).toHaveLength(0);
  });

  it('reports "All systems operational" with no services', async () => {
    const res = await request(app).get('/api/public/status');
    expect(res.body.data.overall.code).toBe('operational');
  });
});

describe('Error handling', () => {
  it('returns JSON 404 for unknown API routes and 400 for malformed JSON', async () => {
    const nf = await request(app).get('/api/does-not-exist');
    expect(nf.status).toBe(404);
    expect(nf.body.success).toBe(false);
    const bad = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{bad json');
    expect(bad.status).toBe(400);
    expect(bad.body.message).toMatch(/json/i);
  });
});
