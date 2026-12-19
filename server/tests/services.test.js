const { app, request, connect, disconnect, clearDb, createUser, createService, bearer } = require('./helpers');
const Incident = require('../models/Incident');

beforeAll(connect);
afterAll(disconnect);
afterEach(clearDb);

describe('Services: create and validate', () => {
  it('lets an engineer create a service and makes them a maintainer', async () => {
    const eng = await createUser('engineer');
    const res = await request(app).post('/api/services').set(bearer(eng.token)).send({ name: 'Billing API', environment: 'Staging', owner: 'Payments' });
    expect(res.status).toBe(201);
    expect(res.body.data.service.healthStatus).toBe('Operational');
    expect(res.body.data.service.maintainers).toContain(String(eng.user._id));
  });

  it('forbids viewers from creating services', async () => {
    const viewer = await createUser('viewer');
    const res = await request(app).post('/api/services').set(bearer(viewer.token)).send({ name: 'X' });
    expect(res.status).toBe(403);
  });

  it('validates input (missing name, bad environment, bad URL)', async () => {
    const admin = await createUser('admin');
    const noName = await request(app).post('/api/services').set(bearer(admin.token)).send({});
    expect(noName.status).toBe(400);
    const badEnv = await request(app).post('/api/services').set(bearer(admin.token)).send({ name: 'A', environment: 'Moon' });
    expect(badEnv.status).toBe(400);
    const badUrl = await request(app).post('/api/services').set(bearer(admin.token)).send({ name: 'A', serviceUrl: 'not a url' });
    expect(badUrl.status).toBe(400);
  });

  it('rejects a duplicate name in the same environment with 409', async () => {
    const admin = await createUser('admin');
    await request(app).post('/api/services').set(bearer(admin.token)).send({ name: 'Dup', environment: 'Production' });
    const again = await request(app).post('/api/services').set(bearer(admin.token)).send({ name: 'Dup', environment: 'Production' });
    expect(again.status).toBe(409);
  });
});

describe('Services: list, search, filter', () => {
  it('filters by environment, searches by name and paginates', async () => {
    const viewer = await createUser('viewer');
    await createService({ name: 'Alpha API', environment: 'Production' });
    await createService({ name: 'Beta API', environment: 'Staging' });
    await createService({ name: 'Gamma Worker', environment: 'Production' });

    const staging = await request(app).get('/api/services?environment=Staging').set(bearer(viewer.token));
    expect(staging.body.data.services).toHaveLength(1);

    const search = await request(app).get('/api/services?search=api').set(bearer(viewer.token));
    expect(search.body.data.services).toHaveLength(2);

    const page = await request(app).get('/api/services?limit=2&page=2').set(bearer(viewer.token));
    expect(page.body.data.services).toHaveLength(1);
    expect(page.body.pagination.total).toBe(3);
  });

  it('shows service detail with its incidents and deployments', async () => {
    const admin = await createUser('admin');
    const svc = await createService();
    await request(app).post('/api/incidents').set(bearer(admin.token)).send({ title: 'Test', service: svc._id, severity: 'SEV-3' });
    const res = await request(app).get(`/api/services/${svc._id}`).set(bearer(admin.token));
    expect(res.status).toBe(200);
    expect(res.body.data.incidents).toHaveLength(1);
    expect(res.body.data.deployments).toEqual([]);
  });

  it('returns 400 for a malformed id and 404 for a missing one', async () => {
    const admin = await createUser('admin');
    expect((await request(app).get('/api/services/abc').set(bearer(admin.token))).status).toBe(400);
    expect((await request(app).get('/api/services/64b64b64b64b64b64b64b64b').set(bearer(admin.token))).status).toBe(404);
  });
});

describe('Services: update and ownership (authorization)', () => {
  it('lets a maintainer and an admin update, but blocks another engineer', async () => {
    const owner = await createUser('engineer');
    const other = await createUser('engineer');
    const admin = await createUser('admin');
    const svc = await createService({ maintainers: [owner.user._id] });

    const byOwner = await request(app).put(`/api/services/${svc._id}`).set(bearer(owner.token)).send({ description: 'updated by owner' });
    expect(byOwner.status).toBe(200);
    expect(byOwner.body.data.service.description).toBe('updated by owner');

    const byOther = await request(app).put(`/api/services/${svc._id}`).set(bearer(other.token)).send({ description: 'hacked' });
    expect(byOther.status).toBe(403);

    const byAdmin = await request(app).put(`/api/services/${svc._id}`).set(bearer(admin.token)).send({ owner: 'Platform' });
    expect(byAdmin.status).toBe(200);
  });

  it("blocks an engineer from changing another engineer's service health", async () => {
    const other = await createUser('engineer');
    const svc = await createService();
    const res = await request(app).patch(`/api/services/${svc._id}/health`).set(bearer(other.token)).send({ healthStatus: 'Down' });
    expect(res.status).toBe(403);
  });
});

describe('Services: delete = safe archive', () => {
  it('blocks deletion while an active incident exists, then archives once resolved', async () => {
    const admin = await createUser('admin');
    const svc = await createService();
    const created = await request(app).post('/api/incidents').set(bearer(admin.token)).send({ title: 'Blocking', service: svc._id });
    const incidentId = created.body.data.incident._id;

    const blocked = await request(app).delete(`/api/services/${svc._id}`).set(bearer(admin.token));
    expect(blocked.status).toBe(409);

    await Incident.findByIdAndUpdate(incidentId, { status: 'Resolved', isActive: false });
    const ok = await request(app).delete(`/api/services/${svc._id}`).set(bearer(admin.token));
    expect(ok.status).toBe(200);

    const list = await request(app).get('/api/services').set(bearer(admin.token));
    expect(list.body.data.services).toHaveLength(0); // hidden, but history is kept
    expect(await Incident.countDocuments({ service: svc._id })).toBe(1);
  });

  it('only admins can delete', async () => {
    const eng = await createUser('engineer');
    const svc = await createService({ maintainers: [eng.user._id] });
    expect((await request(app).delete(`/api/services/${svc._id}`).set(bearer(eng.token))).status).toBe(403);
  });
});
