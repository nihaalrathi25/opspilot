const { app, request, connect, disconnect, clearDb, createUser, bearer } = require('./helpers');

beforeAll(connect);
afterAll(disconnect);
afterEach(clearDb);

const valid = { name: 'Test User', email: 'test@example.com', password: 'Passw0rdTest' };

describe('Auth: registration', () => {
  it('registers a user as viewer and never returns the password', async () => {
    const res = await request(app).post('/api/auth/register').send(valid);
    expect(res.status).toBe(201);
    expect(res.body.data.token).toBeTruthy();
    expect(res.body.data.user.role).toBe('viewer');
    expect(JSON.stringify(res.body)).not.toContain('Passw0rdTest');
  });

  it('ignores a role sent by the client (no self-promotion to admin)', async () => {
    const res = await request(app).post('/api/auth/register').send({ ...valid, role: 'admin' });
    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('viewer');
  });

  it('rejects a duplicate email with 409', async () => {
    await request(app).post('/api/auth/register').send(valid);
    const res = await request(app).post('/api/auth/register').send(valid);
    expect(res.status).toBe(409);
  });

  it('rejects weak passwords and bad emails with 400', async () => {
    const weak = await request(app).post('/api/auth/register').send({ ...valid, password: 'short' });
    expect(weak.status).toBe(400);
    const noNumber = await request(app).post('/api/auth/register').send({ ...valid, password: 'onlyletters' });
    expect(noNumber.status).toBe(400);
    const badEmail = await request(app).post('/api/auth/register').send({ ...valid, email: 'nope' });
    expect(badEmail.status).toBe(400);
    expect(badEmail.body.success).toBe(false);
  });
});

describe('Auth: login', () => {
  beforeEach(async () => {
    await request(app).post('/api/auth/register').send(valid);
  });

  it('logs in with correct credentials', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: valid.email, password: valid.password });
    expect(res.status).toBe(200);
    expect(res.body.data.token).toBeTruthy();
  });

  it('rejects a wrong password and an unknown email with the same 401 message', async () => {
    const wrong = await request(app).post('/api/auth/login').send({ email: valid.email, password: 'WrongPass1' });
    const unknown = await request(app).post('/api/auth/login').send({ email: 'nobody@example.com', password: 'Passw0rdTest' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.message).toBe(unknown.body.message);
  });
});

describe('Auth: protected routes', () => {
  it('returns 401 without a token', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    expect((await request(app).get('/api/services')).status).toBe(401);
    expect((await request(app).get('/api/incidents')).status).toBe(401);
  });

  it('returns 401 for a garbage token', async () => {
    const res = await request(app).get('/api/auth/me').set(bearer('not-a-real-token'));
    expect(res.status).toBe(401);
  });

  it('returns the current user with a valid token', async () => {
    const { token, user } = await createUser('engineer');
    const res = await request(app).get('/api/auth/me').set(bearer(token));
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe(user.email);
  });

  it('lets a user update their own name', async () => {
    const { token } = await createUser('viewer');
    const res = await request(app).put('/api/auth/me').set(bearer(token)).send({ name: 'New Name' });
    expect(res.status).toBe(200);
    expect(res.body.data.user.name).toBe('New Name');
  });
});

describe('Role-based access control', () => {
  it('only admins can change roles', async () => {
    const admin = await createUser('admin');
    const eng = await createUser('engineer');
    const target = await createUser('viewer');

    const denied = await request(app).patch(`/api/users/${target.user._id}/role`).set(bearer(eng.token)).send({ role: 'admin' });
    expect(denied.status).toBe(403);

    const allowed = await request(app).patch(`/api/users/${target.user._id}/role`).set(bearer(admin.token)).send({ role: 'engineer' });
    expect(allowed.status).toBe(200);
    expect(allowed.body.data.user.role).toBe('engineer');
  });

  it('an admin cannot change their own role', async () => {
    const admin = await createUser('admin');
    const res = await request(app).patch(`/api/users/${admin.user._id}/role`).set(bearer(admin.token)).send({ role: 'viewer' });
    expect(res.status).toBe(400);
  });

  it('viewers cannot list users', async () => {
    const viewer = await createUser('viewer');
    expect((await request(app).get('/api/users').set(bearer(viewer.token))).status).toBe(403);
  });
});
