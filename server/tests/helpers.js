// Test helpers. IMPORTANT: env vars must be set BEFORE the app is required.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-test-secret-123456';

const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../app'); // also registers all models
const User = require('../models/User');
const Service = require('../models/Service');

let mongod;
let counter = 0;

// Each test file gets its own throw-away in-memory MongoDB, so tests never touch real data.
async function connect() {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Promise.all(Object.values(mongoose.models).map((m) => m.init())); // build indexes
}

async function disconnect() {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
}

async function clearDb() {
  await Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({})));
}

async function createUser(role = 'viewer', overrides = {}) {
  counter += 1;
  const user = await User.create({ name: `${role} ${counter}`, email: `${role}${counter}@test.com`, password: 'Passw0rdTest', role, ...overrides });
  const token = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '1h' });
  return { user, token };
}

const bearer = (token) => ({ Authorization: `Bearer ${token}` });

async function createService(overrides = {}) {
  counter += 1;
  return Service.create({ name: `Service ${counter}`, environment: 'Production', ...overrides });
}

module.exports = { app, request, connect, disconnect, clearDb, createUser, createService, bearer };
