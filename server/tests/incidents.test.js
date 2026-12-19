const { app, request, connect, disconnect, clearDb, createUser, createService, bearer } = require('./helpers');
const Incident = require('../models/Incident');
const IncidentEvent = require('../models/IncidentEvent');
const incidentService = require('../services/incidentService');
const engine = require('../simulation/simulationEngine');

beforeAll(connect);
afterAll(disconnect);
afterEach(clearDb);

async function makeIncident(token, serviceId, extra = {}) {
  const res = await request(app).post('/api/incidents').set(bearer(token)).send({ title: 'Checkout errors', service: serviceId, severity: 'SEV-2', ...extra });
  return res.body.data.incident;
}
const timelineOf = async (token, id) => (await request(app).get(`/api/incidents/${id}`).set(bearer(token))).body.data.events;

describe('Incidents: creation and timeline', () => {
  it('creates an incident and records an incident_created event', async () => {
    const eng = await createUser('engineer');
    const svc = await createService();
    const res = await request(app).post('/api/incidents').set(bearer(eng.token)).send({ title: 'DB slow', service: svc._id, severity: 'SEV-2' });
    expect(res.status).toBe(201);
    expect(res.body.data.incident.status).toBe('Open');

    const events = await timelineOf(eng.token, res.body.data.incident._id);
    expect(events).toHaveLength(1);
    expect(events[0].eventType).toBe('incident_created');
  });

  it('validates input and rejects viewers', async () => {
    const eng = await createUser('engineer');
    const viewer = await createUser('viewer');
    const svc = await createService();
    expect((await request(app).post('/api/incidents').set(bearer(eng.token)).send({ service: svc._id })).status).toBe(400);
    expect((await request(app).post('/api/incidents').set(bearer(eng.token)).send({ title: 'x', service: svc._id, severity: 'SEV-9' })).status).toBe(400);
    expect((await request(app).post('/api/incidents').set(bearer(viewer.token)).send({ title: 'x', service: svc._id })).status).toBe(403);
  });

  it('returns 404 when the service does not exist', async () => {
    const eng = await createUser('engineer');
    const res = await request(app).post('/api/incidents').set(bearer(eng.token)).send({ title: 'x', service: '64b64b64b64b64b64b64b64b' });
    expect(res.status).toBe(404);
  });

  it('filters by severity and status and searches by title', async () => {
    const eng = await createUser('engineer');
    const svc = await createService();
    await makeIncident(eng.token, svc._id, { title: 'Payment outage', severity: 'SEV-1' });
    await makeIncident(eng.token, svc._id, { title: 'Slow search', severity: 'SEV-4' });
    const sev = await request(app).get('/api/incidents?severity=SEV-1').set(bearer(eng.token));
    expect(sev.body.data.incidents).toHaveLength(1);
    const search = await request(app).get('/api/incidents?search=search').set(bearer(eng.token));
    expect(search.body.data.incidents[0].title).toBe('Slow search');
    const open = await request(app).get('/api/incidents?status=Open').set(bearer(eng.token));
    expect(open.body.pagination.total).toBe(2);
  });
});

describe('Incidents: assignment', () => {
  it('lets an admin assign an engineer and logs it', async () => {
    const admin = await createUser('admin');
    const eng = await createUser('engineer');
    const svc = await createService();
    const inc = await makeIncident(admin.token, svc._id);
    const res = await request(app).patch(`/api/incidents/${inc._id}/assign`).set(bearer(admin.token)).send({ assignedTo: eng.user._id });
    expect(res.status).toBe(200);
    expect(res.body.data.incident.assignedTo).toBe(String(eng.user._id));
    const events = await timelineOf(admin.token, inc._id);
    expect(events.map((e) => e.eventType)).toContain('engineer_assigned');
  });

  it('lets an engineer take an incident for themselves but not assign it to someone else', async () => {
    const eng = await createUser('engineer');
    const other = await createUser('engineer');
    const svc = await createService();
    const inc = await makeIncident(eng.token, svc._id);
    expect((await request(app).patch(`/api/incidents/${inc._id}/assign`).set(bearer(eng.token)).send({ assignedTo: other.user._id })).status).toBe(403);
    expect((await request(app).patch(`/api/incidents/${inc._id}/assign`).set(bearer(eng.token)).send({ assignedTo: eng.user._id })).status).toBe(200);
  });

  it('refuses to assign a viewer', async () => {
    const admin = await createUser('admin');
    const viewer = await createUser('viewer');
    const svc = await createService();
    const inc = await makeIncident(admin.token, svc._id);
    expect((await request(app).patch(`/api/incidents/${inc._id}/assign`).set(bearer(admin.token)).send({ assignedTo: viewer.user._id })).status).toBe(400);
  });

  it("prevents an engineer from modifying another engineer's incident", async () => {
    const admin = await createUser('admin');
    const owner = await createUser('engineer');
    const intruder = await createUser('engineer');
    const svc = await createService();
    const inc = await makeIncident(admin.token, svc._id);
    await request(app).patch(`/api/incidents/${inc._id}/assign`).set(bearer(admin.token)).send({ assignedTo: owner.user._id });

    expect((await request(app).patch(`/api/incidents/${inc._id}/status`).set(bearer(intruder.token)).send({ status: 'Investigating' })).status).toBe(403);
    expect((await request(app).put(`/api/incidents/${inc._id}`).set(bearer(intruder.token)).send({ title: 'hijack' })).status).toBe(403);
    expect((await request(app).post(`/api/incidents/${inc._id}/events`).set(bearer(intruder.token)).send({ eventType: 'investigation_note', description: 'x' })).status).toBe(403);
    expect((await request(app).patch(`/api/incidents/${inc._id}/status`).set(bearer(owner.token)).send({ status: 'Investigating' })).status).toBe(200);
  });
});

describe('Incidents: status transitions', () => {
  it('moves through the lifecycle and records timeline events', async () => {
    const eng = await createUser('engineer');
    const svc = await createService();
    const inc = await makeIncident(eng.token, svc._id);

    const inv = await request(app).patch(`/api/incidents/${inc._id}/status`).set(bearer(eng.token)).send({ status: 'Investigating' });
    expect(inv.status).toBe(200);
    await request(app).patch(`/api/incidents/${inc._id}/status`).set(bearer(eng.token)).send({ status: 'Identified', rootCause: 'Bad config' });
    await request(app).patch(`/api/incidents/${inc._id}/status`).set(bearer(eng.token)).send({ status: 'Monitoring' });
    const resolved = await request(app).patch(`/api/incidents/${inc._id}/status`).set(bearer(eng.token)).send({ status: 'Resolved', resolutionNotes: 'Reverted config' });
    expect(resolved.status).toBe(200);
    expect(resolved.body.data.incident.resolvedAt).toBeTruthy();
    expect(resolved.body.data.incident.isActive).toBe(false);

    const types = (await timelineOf(eng.token, inc._id)).map((e) => e.eventType);
    expect(types).toEqual(['incident_created', 'investigation_started', 'status_changed', 'status_changed', 'incident_resolved']);
  });

  it('rejects invalid transitions and resolving without notes', async () => {
    const eng = await createUser('engineer');
    const svc = await createService();
    const inc = await makeIncident(eng.token, svc._id);
    const noNotes = await request(app).patch(`/api/incidents/${inc._id}/status`).set(bearer(eng.token)).send({ status: 'Resolved' });
    expect(noNotes.status).toBe(400);

    await request(app).patch(`/api/incidents/${inc._id}/status`).set(bearer(eng.token)).send({ status: 'Resolved', resolutionNotes: 'done' });
    const back = await request(app).patch(`/api/incidents/${inc._id}/status`).set(bearer(eng.token)).send({ status: 'Open' });
    expect(back.status).toBe(400);
    await request(app).patch(`/api/incidents/${inc._id}/status`).set(bearer(eng.token)).send({ status: 'Closed' });
    const afterClosed = await request(app).patch(`/api/incidents/${inc._id}/status`).set(bearer(eng.token)).send({ status: 'Investigating' });
    expect(afterClosed.status).toBe(400);
  });

  it('records a severity change in the timeline', async () => {
    const eng = await createUser('engineer');
    const svc = await createService();
    const inc = await makeIncident(eng.token, svc._id, { severity: 'SEV-3' });
    await request(app).put(`/api/incidents/${inc._id}`).set(bearer(eng.token)).send({ severity: 'SEV-1' });
    const events = await timelineOf(eng.token, inc._id);
    expect(events.map((e) => e.eventType)).toContain('severity_changed');
  });

  it('stores investigation notes and returns the timeline in chronological order', async () => {
    const eng = await createUser('engineer');
    const svc = await createService();
    const inc = await makeIncident(eng.token, svc._id);
    await request(app).post(`/api/incidents/${inc._id}/events`).set(bearer(eng.token)).send({ eventType: 'investigation_note', description: 'First note' });
    await request(app).post(`/api/incidents/${inc._id}/events`).set(bearer(eng.token)).send({ eventType: 'investigation_note', description: 'Second note' });
    const bad = await request(app).post(`/api/incidents/${inc._id}/events`).set(bearer(eng.token)).send({ eventType: 'incident_resolved', description: 'forged' });
    expect(bad.status).toBe(400); // users cannot forge system event types

    const events = await timelineOf(eng.token, inc._id);
    expect(events.map((e) => e.description).slice(1)).toEqual(['First note', 'Second note']);
    const times = events.map((e) => new Date(e.createdAt).getTime());
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    expect(await IncidentEvent.countDocuments({ incident: inc._id })).toBe(3); // persisted in MongoDB
  });
});

describe('Workflow 1: simulated failure -> incident -> runbook -> recovery -> resolution', () => {
  it('runs the whole flow and persists every step', async () => {
    const admin = await createUser('admin');
    const eng = await createUser('engineer');
    const svc = await createService({ name: 'Payment Service' });

    // 1-4. Admin triggers a simulated high-CPU failure -> Degraded + incident created by the system
    const fail = await request(app).post('/api/simulation/failure').set(bearer(admin.token)).send({ serviceId: svc._id, scenario: 'high-cpu' });
    expect(fail.status).toBe(200);
    expect(fail.body.data.service.healthStatus).toBe('Degraded');

    const list = await request(app).get('/api/incidents?active=true').set(bearer(admin.token));
    expect(list.body.data.incidents).toHaveLength(1);
    const inc = list.body.data.incidents[0];
    expect(inc.source).toBe('simulation');

    // Repeated ticks while the problem persists must NOT create duplicates
    await engine.tickAll();
    await engine.tickAll();
    expect(await Incident.countDocuments({ service: svc._id, isActive: true })).toBe(1);

    // 6-9. Assign, investigate, attach runbook, complete a step
    await request(app).patch(`/api/incidents/${inc._id}/assign`).set(bearer(admin.token)).send({ assignedTo: eng.user._id });
    await request(app).patch(`/api/incidents/${inc._id}/status`).set(bearer(eng.token)).send({ status: 'Investigating' });
    const rb = await request(app).post('/api/runbooks').set(bearer(eng.token)).send({ title: 'High CPU', steps: [{ title: 'Check graph' }, { title: 'Scale up' }] });
    const runbook = rb.body.data.runbook;
    const attach = await request(app).post(`/api/incidents/${inc._id}/runbooks`).set(bearer(eng.token)).send({ runbookId: runbook._id });
    expect(attach.status).toBe(200);
    const step = await request(app).patch(`/api/incidents/${inc._id}/runbooks/${runbook._id}/steps/${runbook.steps[0]._id}`).set(bearer(eng.token)).send({ completed: true });
    expect(step.status).toBe(200);
    const saved = await Incident.findById(inc._id);
    expect(saved.runbooks[0].completedSteps).toHaveLength(1);

    // 10. Service recovers -> recovery event on the timeline
    const rec = await request(app).post('/api/simulation/recovery').set(bearer(admin.token)).send({ serviceId: svc._id });
    expect(rec.body.data.service.healthStatus).toBe('Operational');

    // 11-12. Resolve, and check the complete timeline
    await request(app).patch(`/api/incidents/${inc._id}/status`).set(bearer(eng.token)).send({ status: 'Resolved', resolutionNotes: 'Scaled up', rootCause: 'Traffic spike' });
    const types = (await timelineOf(admin.token, inc._id)).map((e) => e.eventType);
    expect(types).toEqual([
      'incident_created', 'engineer_assigned', 'investigation_started', 'runbook_attached',
      'runbook_step_completed', 'service_recovered', 'incident_resolved',
    ]);
  });

  it('opens a DOWN incident when a service goes down', async () => {
    const admin = await createUser('admin');
    const svc = await createService();
    const res = await request(app).post('/api/simulation/failure').set(bearer(admin.token)).send({ serviceId: svc._id });
    expect(res.body.data.service.healthStatus).toBe('Down');
    const inc = await Incident.findOne({ service: svc._id });
    expect(inc.severity).toBe('SEV-1');
    expect(inc.conditionKey).toBe('DOWN');
  });

  it('never creates duplicate active incidents, even under concurrent calls', async () => {
    const svc = await createService();
    const results = await Promise.all(Array.from({ length: 5 }, () => incidentService.openFromHealth(svc, 'HIGH_CPU')));
    const ids = new Set(results.map((r) => String(r._id)));
    expect(ids.size).toBe(1);
    expect(await Incident.countDocuments({ service: svc._id, isActive: true })).toBe(1);
  });

  it('allows a new incident for the same condition after the first is resolved', async () => {
    const svc = await createService();
    const first = await incidentService.openFromHealth(svc, 'HIGH_CPU');
    await Incident.findByIdAndUpdate(first._id, { status: 'Resolved' }).then(async () => {
      const doc = await Incident.findById(first._id);
      await doc.save(); // pre-save hook flips isActive to false
    });
    const second = await incidentService.openFromHealth(svc, 'HIGH_CPU');
    expect(String(second._id)).not.toBe(String(first._id));
  });
});

describe('Simulation permissions and engine', () => {
  it('only admins can trigger failures; unauthenticated users cannot', async () => {
    const eng = await createUser('engineer');
    const svc = await createService();
    expect((await request(app).post('/api/simulation/failure').set(bearer(eng.token)).send({ serviceId: svc._id })).status).toBe(403);
    expect((await request(app).post('/api/simulation/failure').send({ serviceId: svc._id })).status).toBe(401);
  });

  it('keeps metrics within bounds and drifts toward the baseline when healthy', async () => {
    const svc = await createService({ cpuUsage: 80, memoryUsage: 80, responseTime: 900 });
    const fixed = () => 0.5; // no random noise
    await engine.stepService(svc, { rng: fixed });
    expect(svc.cpuUsage).toBeLessThan(80);
    expect(svc.cpuUsage).toBeGreaterThanOrEqual(0);
    expect(svc.responseTime).toBeLessThan(900);
  });

  it('reports simulation status with thresholds and a simulated label', async () => {
    const admin = await createUser('admin');
    const res = await request(app).get('/api/simulation/status').set(bearer(admin.token));
    expect(res.status).toBe(200);
    expect(res.body.data.simulated).toBe(true);
    expect(res.body.data.thresholds.cpu).toBeGreaterThan(0);
  });

  it('manual health override to Down creates an incident and back to Operational records recovery', async () => {
    const admin = await createUser('admin');
    const svc = await createService();
    await request(app).patch(`/api/services/${svc._id}/health`).set(bearer(admin.token)).send({ healthStatus: 'Down' });
    const inc = await Incident.findOne({ service: svc._id });
    expect(inc).toBeTruthy();
    await request(app).patch(`/api/services/${svc._id}/health`).set(bearer(admin.token)).send({ healthStatus: 'Operational' });
    expect(await IncidentEvent.countDocuments({ incident: inc._id, eventType: 'service_recovered' })).toBe(1);
  });
});

describe('Incidents + runbooks: step toggling', () => {
  it('can untick a completed step', async () => {
    const eng = await createUser('engineer');
    const svc = await createService();
    const inc = await makeIncident(eng.token, svc._id);
    const rb = (await request(app).post('/api/runbooks').set(bearer(eng.token)).send({ title: 'RB', steps: [{ title: 'One' }] })).body.data.runbook;
    await request(app).post(`/api/incidents/${inc._id}/runbooks`).set(bearer(eng.token)).send({ runbookId: rb._id });
    const url = `/api/incidents/${inc._id}/runbooks/${rb._id}/steps/${rb.steps[0]._id}`;
    await request(app).patch(url).set(bearer(eng.token)).send({ completed: true });
    await request(app).patch(url).set(bearer(eng.token)).send({ completed: false });
    expect((await Incident.findById(inc._id)).runbooks[0].completedSteps).toHaveLength(0);
    const dup = await request(app).post(`/api/incidents/${inc._id}/runbooks`).set(bearer(eng.token)).send({ runbookId: rb._id });
    expect(dup.status).toBe(409);
  });
});
