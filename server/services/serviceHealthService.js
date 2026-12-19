const HealthSnapshot = require('../models/HealthSnapshot');
const incidents = require('./incidentService');
const T = require('../simulation/thresholds');

// Decide health from metrics + active scenario. Returns the status and which condition caused it.
function evaluate(metrics, scenario) {
  if (scenario === 'down') return { status: 'Down', condition: 'DOWN' };
  if (metrics.cpuUsage >= T.cpu) return { status: 'Degraded', condition: 'HIGH_CPU' };
  if (metrics.memoryUsage >= T.memory) return { status: 'Degraded', condition: 'HIGH_MEMORY' };
  if (metrics.responseTime >= T.responseTime) return { status: 'Degraded', condition: 'SLOW_RESPONSE' };
  return { status: 'Operational', condition: null };
}

// Save new metrics + status, record a snapshot, and trigger incident logic if the status changed.
async function commit(service, metrics, status, condition) {
  const previous = service.healthStatus;
  service.cpuUsage = metrics.cpuUsage;
  service.memoryUsage = metrics.memoryUsage;
  service.responseTime = metrics.responseTime;
  service.healthStatus = status;
  service.lastHealthCheck = new Date();
  await service.save();

  await HealthSnapshot.create({
    service: service._id,
    healthStatus: status,
    responseTime: service.responseTime,
    cpuUsage: service.cpuUsage,
    memoryUsage: service.memoryUsage,
  });

  if (previous !== status) {
    if (status === 'Degraded' || status === 'Down') {
      await incidents.openFromHealth(service, condition); // creates once, never duplicates
    } else if (status === 'Operational' && (previous === 'Degraded' || previous === 'Down')) {
      await incidents.recordRecovery(service);
    }
  }
  return service;
}

module.exports = { evaluate, commit };
