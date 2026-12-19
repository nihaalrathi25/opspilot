const Service = require('../models/Service');
const AppError = require('../utils/AppError');
const env = require('../config/env');
const T = require('./thresholds');
const health = require('../services/serviceHealthService');
const { SCENARIOS } = require('../utils/constants');

// ALL metrics come from here (the backend). The frontend only displays what the API returns.
const state = { timer: null, ticking: false, lastTickAt: null };

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const round = (v) => Math.round(v * 10) / 10;
// Move `cur` a fraction `f` of the way to `target`, plus a little random noise.
const approach = (cur, target, f, noise, rng) => cur + (target - cur) * f + (rng() - 0.5) * 2 * noise;

// Advance ONE service by one simulated step and save the result.
async function stepService(service, { immediate = false, rng = Math.random } = {}) {
  if (service.healthStatus === 'Maintenance') return service; // not monitored while in maintenance

  const scenario = service.simulation ? service.simulation.scenario : null;
  const b = service.baseline;
  let target = { cpuUsage: b.cpu, memoryUsage: b.memory, responseTime: b.responseTime };
  if (scenario === 'high-cpu') target.cpuUsage = 96;
  if (scenario === 'high-memory') target.memoryUsage = 95;
  if (scenario === 'slow-response') target.responseTime = Math.max(2400, b.responseTime * 8);
  if (scenario === 'down') target = { cpuUsage: 0, memoryUsage: 0, responseTime: 0 };

  const jump = immediate || scenario === 'down'; // jump straight to target, no noise
  const f = jump ? 1 : T.drift;
  const noise = jump ? 0 : 1;
  const metrics = {
    cpuUsage: round(clamp(approach(service.cpuUsage, target.cpuUsage, f, 4 * noise, rng), 0, 100)),
    memoryUsage: round(clamp(approach(service.memoryUsage, target.memoryUsage, f, 2 * noise, rng), 0, 100)),
    responseTime: Math.round(Math.max(0, approach(service.responseTime, target.responseTime, f, 15 * noise, rng))),
  };
  const { status, condition } = health.evaluate(metrics, scenario);
  return health.commit(service, metrics, status, condition);
}

async function findActiveService(id) {
  const service = await Service.findOne({ _id: id, archived: false });
  if (!service) throw new AppError(404, 'Service not found');
  return service;
}

// Admin action: start a failure scenario (default: down).
async function applyScenario(serviceId, scenario = 'down') {
  if (!SCENARIOS.includes(scenario)) throw new AppError(400, `Unknown scenario: ${scenario}`);
  const service = await findActiveService(serviceId);
  if (service.healthStatus === 'Maintenance') throw new AppError(409, 'Service is in maintenance');
  service.simulation.scenario = scenario;
  return stepService(service, { immediate: true });
}

// Admin action: end the failure and return to baseline metrics.
async function recoverService(serviceId) {
  const service = await findActiveService(serviceId);
  service.simulation.scenario = null;
  if (service.healthStatus === 'Maintenance') service.healthStatus = 'Operational';
  return stepService(service, { immediate: true });
}

// Manual health override (PATCH /services/:id/health) expressed with the same machinery.
async function overrideHealth(service, status) {
  if (status === 'Maintenance') {
    service.simulation.scenario = null;
    return health.commit(service, { cpuUsage: service.cpuUsage, memoryUsage: service.memoryUsage, responseTime: service.responseTime }, 'Maintenance', null);
  }
  if (status === 'Operational') {
    service.simulation.scenario = null;
    if (service.healthStatus === 'Maintenance') service.healthStatus = 'Operational';
    return stepService(service, { immediate: true });
  }
  service.simulation.scenario = status === 'Down' ? 'down' : 'high-cpu';
  if (service.healthStatus === 'Maintenance') service.healthStatus = 'Operational';
  return stepService(service, { immediate: true });
}

// One tick for every active service.
async function tickAll({ rng = Math.random } = {}) {
  if (state.ticking) return 0;
  state.ticking = true;
  try {
    const services = await Service.find({ archived: false });
    for (const service of services) {
      if (env.sim.randomEvents && service.healthStatus !== 'Maintenance') {
        const active = service.simulation && service.simulation.scenario;
        if (!active && rng() < T.randomFailureChance) {
          service.simulation.scenario = ['high-cpu', 'high-memory', 'slow-response', 'down'][Math.floor(rng() * 4)];
        } else if (active && rng() < T.randomRecoveryChance) {
          service.simulation.scenario = null;
        }
      }
      await stepService(service, { rng });
    }
    state.lastTickAt = new Date();
    return services.length;
  } finally {
    state.ticking = false;
  }
}

function start() {
  if (state.timer) return;
  state.timer = setInterval(() => tickAll().catch((e) => console.error('Simulation tick failed:', e)), env.sim.tickMs);
  state.timer.unref();
}

function stop() {
  if (state.timer) clearInterval(state.timer);
  state.timer = null;
}

async function getStatus() {
  const active = await Service.find({ archived: false, 'simulation.scenario': { $ne: null } }).select('name environment simulation healthStatus').lean();
  return {
    simulated: true,
    note: 'All metrics are simulated by the OpsPilot backend. No real cloud infrastructure is monitored.',
    running: !!state.timer,
    intervalMs: env.sim.tickMs,
    randomEvents: env.sim.randomEvents,
    lastTickAt: state.lastTickAt,
    thresholds: { cpu: T.cpu, memory: T.memory, responseTime: T.responseTime },
    activeScenarios: active.map((s) => ({ service: s._id, name: s.name, environment: s.environment, scenario: s.simulation.scenario, healthStatus: s.healthStatus })),
  };
}

module.exports = { stepService, applyScenario, recoverService, overrideHealth, tickAll, start, stop, getStatus };
