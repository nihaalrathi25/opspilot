const engine = require('../simulation/simulationEngine');
const worker = require('../simulation/deploymentWorker');
const { asyncHandler, ok } = require('../utils/helpers');

exports.failure = asyncHandler(async (req, res) => {
  const service = await engine.applyScenario(req.body.serviceId, req.body.scenario || 'down');
  ok(res, { service }, `Simulated failure started on ${service.name}`);
});

exports.recovery = asyncHandler(async (req, res) => {
  const service = await engine.recoverService(req.body.serviceId);
  ok(res, { service }, `${service.name} recovered (simulated)`);
});

exports.deployment = asyncHandler(async (req, res) => {
  const { serviceId, version, outcome, branch, commitHash, notes } = req.body;
  const plannedOutcome = outcome === 'success' || outcome === 'failure' ? outcome : null;
  const deployment = await worker.launch({ service: serviceId, version, branch, commitHash, notes, plannedOutcome }, req.user);
  ok(res, { deployment }, 'Simulated deployment started', 201);
});

exports.status = asyncHandler(async (req, res) => ok(res, await engine.getStatus()));

exports.tick = asyncHandler(async (req, res) => {
  const count = await engine.tickAll();
  ok(res, { servicesUpdated: count }, 'Simulation tick complete');
});
