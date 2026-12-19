const { app, request, connect, disconnect, clearDb, createUser, createService, bearer } = require('./helpers');

beforeAll(connect);
afterAll(disconnect);
afterEach(clearDb);

const body = {
  title: 'High CPU Utilization',
  description: 'Steps for sustained high CPU',
  category: 'Performance',
  severity: 'SEV-3',
  steps: [{ title: 'Check graph', instruction: 'Look at the last hour' }, { title: 'Scale up' }],
};

describe('Runbooks: CRUD', () => {
  it('creates a runbook with numbered steps that each have an id', async () => {
    const eng = await createUser('engineer');
    const res = await request(app).post('/api/runbooks').set(bearer(eng.token)).send(body);
    expect(res.status).toBe(201);
    const { steps } = res.body.data.runbook;
    expect(steps.map((s) => s.order)).toEqual([1, 2]);
    expect(steps[0]._id).toBeTruthy();
  });

  it('validates input and blocks viewers', async () => {
    const eng = await createUser('engineer');
    const viewer = await createUser('viewer');
    expect((await request(app).post('/api/runbooks').set(bearer(eng.token)).send({ description: 'no title' })).status).toBe(400);
    expect((await request(app).post('/api/runbooks').set(bearer(eng.token)).send({ title: 'x', steps: [{ title: '' }] })).status).toBe(400);
    expect((await request(app).post('/api/runbooks').set(bearer(viewer.token)).send(body)).status).toBe(403);
  });

  it('lists, searches by title and fetches one', async () => {
    const eng = await createUser('engineer');
    const viewer = await createUser('viewer');
    const svc = await createService();
    await request(app).post('/api/runbooks').set(bearer(eng.token)).send(body);
    await request(app).post('/api/runbooks').set(bearer(eng.token)).send({ title: 'Database Failover', service: svc._id, steps: [] });

    const all = await request(app).get('/api/runbooks').set(bearer(viewer.token));
    expect(all.body.data.runbooks).toHaveLength(2);
    const search = await request(app).get('/api/runbooks?search=cpu').set(bearer(viewer.token));
    expect(search.body.data.runbooks).toHaveLength(1);
    const related = await request(app).get(`/api/runbooks?relatedTo=${svc._id}`).set(bearer(viewer.token));
    expect(related.body.data.runbooks).toHaveLength(2); // its own + the general one

    const one = await request(app).get(`/api/runbooks/${search.body.data.runbooks[0]._id}`).set(bearer(viewer.token));
    expect(one.status).toBe(200);
    expect(one.body.data.runbook.title).toBe('High CPU Utilization');
  });

  it('updates steps, keeping the ids of existing steps', async () => {
    const eng = await createUser('engineer');
    const created = (await request(app).post('/api/runbooks').set(bearer(eng.token)).send(body)).body.data.runbook;
    const keep = created.steps[0];
    const res = await request(app)
      .put(`/api/runbooks/${created._id}`)
      .set(bearer(eng.token))
      .send({ title: 'Renamed', steps: [{ _id: keep._id, title: 'Check graph (edited)' }, { title: 'Brand new step' }] });
    expect(res.status).toBe(200);
    expect(res.body.data.runbook.title).toBe('Renamed');
    expect(res.body.data.runbook.steps[0]._id).toBe(keep._id);
    expect(res.body.data.runbook.steps).toHaveLength(2);
  });

  it('deletes a runbook and then returns 404', async () => {
    const eng = await createUser('engineer');
    const created = (await request(app).post('/api/runbooks').set(bearer(eng.token)).send(body)).body.data.runbook;
    expect((await request(app).delete(`/api/runbooks/${created._id}`).set(bearer(eng.token))).status).toBe(200);
    expect((await request(app).get(`/api/runbooks/${created._id}`).set(bearer(eng.token))).status).toBe(404);
  });
});

describe("Runbooks: another user's resources", () => {
  it("blocks an engineer from editing or deleting another engineer's runbook, but admins can", async () => {
    const author = await createUser('engineer');
    const other = await createUser('engineer');
    const admin = await createUser('admin');
    const created = (await request(app).post('/api/runbooks').set(bearer(author.token)).send(body)).body.data.runbook;

    expect((await request(app).put(`/api/runbooks/${created._id}`).set(bearer(other.token)).send({ title: 'Hacked' })).status).toBe(403);
    expect((await request(app).delete(`/api/runbooks/${created._id}`).set(bearer(other.token))).status).toBe(403);
    expect((await request(app).put(`/api/runbooks/${created._id}`).set(bearer(admin.token)).send({ title: 'Admin edit' })).status).toBe(200);
    expect((await request(app).delete(`/api/runbooks/${created._id}`).set(bearer(admin.token))).status).toBe(200);
  });
});
