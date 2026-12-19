const { app, request, connect, disconnect, clearDb, createUser, createService, bearer } = require('./helpers');
const Deployment = require('../models/Deployment');
const IncidentEvent = require('../models/IncidentEvent');
const worker = require('../simulation/deploymentWorker');

beforeAll(connect);
afterAll(disconnect);
afterEach(clearDb);

// In tests the worker does NOT auto-advance on timers, so we call advance() ourselves = deterministic.
async function simulate(token, serviceId, outcome, version = '2.1.0') {
  const res = await request(app).post('/api/simulation/deployment').set(bearer(token)).send({ serviceId, version, outcome });
  return res.body.data.deployment;
}

describe('Deployments: creation and permissions', () => {
  it('creates a Pending deployment that inherits the service environment', async () => {
    const eng = await createUser('engineer');
    const svc = await createService({ name: 'Payment Service', environment: 'Staging' });
    const res = await request(app).post('/api/deployments').set(bearer(eng.token)).send({ service: svc._id, version: '2.1.0', branch: 'main', commitHash: 'abc1234' });
    expect(res.status).toBe(201);
    expect(res.body.data.deployment.status).toBe('Pending');
    expect(res.body.data.deployment.environment).toBe('Staging');
    expect(res.body.data.deployment.events[0].type).toBe('created');
  });

  it('validates input, rejects viewers and unknown services', async () => {
    const eng = await createUser('engineer');
    const viewer = await createUser('viewer');
    const svc = await createService();
    expect((await request(app).post('/api/deployments').set(bearer(eng.token)).send({ service: svc._id })).status).toBe(400);
    expect((await request(app).post('/api/deployments').set(bearer(viewer.token)).send({ service: svc._id, version: '1' })).status).toBe(403);
    expect((await request(app).post('/api/deployments').set(bearer(eng.token)).send({ service: '64b64b64b64b64b64b64b64b', version: '1' })).status).toBe(404);
  });

  it('filters history by environment and service', async () => {
    const eng = await createUser('engineer');
    const prod = await createService({ environment: 'Production' });
    const stg = await createService({ environment: 'Staging' });
    await simulate(eng.token, prod._id, 'success', '1.0.0');
    await simulate(eng.token, stg._id, 'success', '1.0.1');
    const res = await request(app).get('/api/deployments?environment=Staging').set(bearer(eng.token));
    expect(res.body.data.deployments).toHaveLength(1);
    const bySvc = await request(app).get(`/api/deployments?service=${prod._id}`).set(bearer(eng.token));
    expect(bySvc.body.data.deployments).toHaveLength(1);
  });
});

describe('Deployments: simulated lifecycle', () => {
  it('goes Pending -> Running -> Successful with events and timestamps', async () => {
    const eng = await createUser('engineer');
    const svc = await createService();
    const dep = await simulate(eng.token, svc._id, 'success');

    await worker.advance(dep._id);
    let saved = await Deployment.findById(dep._id);
    expect(saved.status).toBe('Running');
    expect(saved.startedAt).toBeTruthy();

    await worker.advance(dep._id);
    saved = await Deployment.findById(dep._id);
    expect(saved.status).toBe('Successful');
    expect(saved.completedAt).toBeTruthy();
    expect(saved.events.map((e) => e.type)).toEqual(['created', 'running', 'successful']);
  });

  it('records a failure with a reason when the planned outcome is failure', async () => {
    const eng = await createUser('engineer');
    const svc = await createService();
    const dep = await simulate(eng.token, svc._id, 'failure');
    await worker.advance(dep._id);
    await worker.advance(dep._id);
    const saved = await Deployment.findById(dep._id);
    expect(saved.status).toBe('Failed');
    expect(saved.failureReason).toMatch(/failure/i);
    expect(saved.events.map((e) => e.type)).toEqual(['created', 'running', 'failed']);
  });

  it('advance() is safe to call on a finished deployment', async () => {
    const eng = await createUser('engineer');
    const svc = await createService();
    const dep = await simulate(eng.token, svc._id, 'success');
    await worker.advance(dep._id);
    await worker.advance(dep._id);
    await worker.advance(dep._id);
    expect((await Deployment.findById(dep._id)).status).toBe('Successful');
  });

  it('rejects invalid manual status transitions', async () => {
    const eng = await createUser('engineer');
    const svc = await createService();
    const dep = await simulate(eng.token, svc._id, 'success');
    const bad = await request(app).patch(`/api/deployments/${dep._id}/status`).set(bearer(eng.token)).send({ status: 'Successful' });
    expect(bad.status).toBe(400); // must go through Running first
    const ok = await request(app).patch(`/api/deployments/${dep._id}/status`).set(bearer(eng.token)).send({ status: 'Running' });
    expect(ok.status).toBe(200);
    const invalid = await request(app).patch(`/api/deployments/${dep._id}/status`).set(bearer(eng.token)).send({ status: 'Exploded' });
    expect(invalid.status).toBe(400);
  });

  it('recoverStuck() resumes deployments left mid-flight (restart safety)', async () => {
    const eng = await createUser('engineer');
    const svc = await createService();
    await simulate(eng.token, svc._id, 'success');
    expect(await worker.recoverStuck()).toBe(1);
  });
});

describe('Workflow 2: failed deployment -> incident -> rollback -> resolution', () => {
  it('runs the whole flow', async () => {
    const admin = await createUser('admin');
    const eng = await createUser('engineer');
    const svc = await createService({ name: 'Payment Service' });

    // 1-4: initiate, run, fail
    const dep = await simulate(eng.token, svc._id, 'failure', '2.1.0');
    await worker.advance(dep._id);
    await worker.advance(dep._id);
    expect((await Deployment.findById(dep._id)).status).toBe('Failed');

    // 5: associate an incident with the deployment
    const created = await request(app).post(`/api/deployments/${dep._id}/incident`).set(bearer(eng.token));
    expect(created.status).toBe(201);
    const incident = created.body.data.incident;
    expect(incident.source).toBe('deployment');
    expect(String(incident.deployment)).toBe(String(dep._id));
    // asking again returns the same active incident instead of a duplicate
    const again = await request(app).post(`/api/deployments/${dep._id}/incident`).set(bearer(eng.token));
    expect(again.body.data.created).toBe(false);
    expect(again.body.data.incident._id).toBe(incident._id);

    // 6-7: investigate and record rollback
    await request(app).patch(`/api/incidents/${incident._id}/assign`).set(bearer(admin.token)).send({ assignedTo: eng.user._id });
    await request(app).patch(`/api/incidents/${incident._id}/status`).set(bearer(eng.token)).send({ status: 'Investigating' });
    const rb = await request(app).post(`/api/deployments/${dep._id}/rollback`).set(bearer(eng.token));
    expect(rb.status).toBe(200);
    expect(rb.body.data.deployment.status).toBe('Rolled Back');
    expect(rb.body.data.deployment.rolledBackAt).toBeTruthy();
    expect(await IncidentEvent.countDocuments({ incident: incident._id, eventType: 'deployment_rolled_back' })).toBe(1);

    // 8: resolve
    const resolved = await request(app).patch(`/api/incidents/${incident._id}/status`).set(bearer(eng.token)).send({ status: 'Resolved', resolutionNotes: 'Rolled back to 2.0.3' });
    expect(resolved.status).toBe(200);

    // detail endpoint exposes linked incident and previous release for comparison
    const detail = await request(app).get(`/api/deployments/${dep._id}`).set(bearer(eng.token));
    expect(detail.body.data.incidents).toHaveLength(1);
  });

  it('only failed deployments can be rolled back or get an incident', async () => {
    const eng = await createUser('engineer');
    const svc = await createService();
    const dep = await simulate(eng.token, svc._id, 'success');
    expect((await request(app).post(`/api/deployments/${dep._id}/rollback`).set(bearer(eng.token))).status).toBe(400); // Pending
    expect((await request(app).post(`/api/deployments/${dep._id}/incident`).set(bearer(eng.token))).status).toBe(400);
    await worker.advance(dep._id);
    await worker.advance(dep._id);
    expect((await request(app).post(`/api/deployments/${dep._id}/rollback`).set(bearer(eng.token))).status).toBe(400); // Successful
  });

  it('viewers cannot roll back', async () => {
    const eng = await createUser('engineer');
    const viewer = await createUser('viewer');
    const svc = await createService();
    const dep = await simulate(eng.token, svc._id, 'failure');
    expect((await request(app).post(`/api/deployments/${dep._id}/rollback`).set(bearer(viewer.token))).status).toBe(403);
  });
});
