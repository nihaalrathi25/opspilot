const Deployment = require('../models/Deployment');
const env = require('../config/env');
const deployments = require('../services/deploymentService');

// Drives a deployment through Pending -> Running -> Successful/Failed on the SERVER.
// State lives in MongoDB, so if the server restarts we can pick up where we left off.

const autoSchedule = () => env.nodeEnv !== 'test'; // tests call advance() by hand

// Move a deployment one step forward. Safe to call twice: it re-reads the status first.
async function advance(id) {
  const dep = await Deployment.findById(id);
  if (!dep) return null;
  if (dep.status === 'Pending') {
    const updated = await deployments.setStatus(id, 'Running');
    if (autoSchedule()) setTimeout(() => advance(id).catch(console.error), env.sim.deployRunningMs).unref();
    return updated;
  }
  if (dep.status === 'Running') {
    const fail = dep.plannedOutcome ? dep.plannedOutcome === 'failure' : Math.random() < env.sim.deployFailureRate;
    return fail
      ? deployments.setStatus(id, 'Failed', { failureReason: 'Simulated failure: health checks did not pass after release.' })
      : deployments.setStatus(id, 'Successful');
  }
  return dep; // already finished
}

// Create a deployment and start its simulated lifecycle.
async function launch(data, user) {
  const dep = await deployments.create(data, user);
  if (autoSchedule()) setTimeout(() => advance(dep._id).catch(console.error), env.sim.deployPendingMs).unref();
  return dep;
}

// On server start: continue deployments that were mid-flight when the server stopped.
async function recoverStuck() {
  const open = await Deployment.find({ status: { $in: ['Pending', 'Running'] } });
  for (const dep of open) {
    const since = dep.status === 'Pending' ? dep.createdAt : dep.startedAt || dep.createdAt;
    const wait = dep.status === 'Pending' ? env.sim.deployPendingMs : env.sim.deployRunningMs;
    const remaining = Math.max(0, wait - (Date.now() - since.getTime()));
    setTimeout(() => advance(dep._id).catch(console.error), remaining).unref();
  }
  return open.length;
}

module.exports = { advance, launch, recoverStuck };
