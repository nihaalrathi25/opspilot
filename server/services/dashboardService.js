const Service = require('../models/Service');
const Incident = require('../models/Incident');
const Deployment = require('../models/Deployment');
const HealthSnapshot = require('../models/HealthSnapshot');
const { successRate } = require('./analyticsService');

// Count of active (not Resolved/Closed) incidents per service id.
async function activeIncidentCounts(serviceIds) {
  const match = { isActive: true };
  if (serviceIds) match.service = { $in: serviceIds };
  const rows = await Incident.aggregate([{ $match: match }, { $group: { _id: '$service', count: { $sum: 1 } } }]);
  return Object.fromEntries(rows.map((r) => [String(r._id), r.count]));
}

async function overview({ environment } = {}) {
  const filter = { archived: false };
  if (environment) filter.environment = environment;
  const services = await Service.find(filter).select('healthStatus responseTime').lean();
  const byStatus = (s) => services.filter((x) => x.healthStatus === s).length;
  // Average response time only over services that are up (a Down service has no response time).
  const responding = services.filter((s) => ['Operational', 'Degraded'].includes(s.healthStatus));

  const [activeIncidents, successfulDeployments] = await Promise.all([
    Incident.countDocuments({ isActive: true }),
    Deployment.countDocuments({ status: 'Successful' }),
  ]);

  return {
    simulated: true,
    totalServices: services.length,
    operational: byStatus('Operational'),
    degraded: byStatus('Degraded'),
    down: byStatus('Down'),
    maintenance: byStatus('Maintenance'),
    activeIncidents,
    successfulDeployments,
    averageResponseTime: responding.length ? Math.round(responding.reduce((n, s) => n + s.responseTime, 0) / responding.length) : null,
  };
}

async function serviceHealth({ environment } = {}) {
  const filter = { archived: false };
  if (environment) filter.environment = environment;
  const services = await Service.find(filter).sort({ name: 1 }).lean();
  const counts = await activeIncidentCounts(services.map((s) => s._id));
  return {
    simulated: true,
    services: services.map((s) => ({ ...s, activeIncidentCount: counts[String(s._id)] || 0 })),
  };
}

async function recentIncidents(limit = 5) {
  return Incident.find().sort({ createdAt: -1 }).limit(limit).populate('service', 'name environment').populate('assignedTo', 'name').lean();
}

async function deploymentSummary() {
  const rows = await Deployment.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]);
  const c = { Pending: 0, Running: 0, Successful: 0, Failed: 0, 'Rolled Back': 0, ...Object.fromEntries(rows.map((r) => [r._id, r.count])) };
  const recent = await Deployment.find().sort({ createdAt: -1 }).limit(5).populate('service', 'name').lean();
  return { counts: c, successRate: successRate(c.Successful, c.Failed, c['Rolled Back']), recent };
}

// Hourly average response time (of up services) for the trend chart.
async function responseTrend({ hours = 24 } = {}) {
  const since = new Date(Date.now() - hours * 3600000);
  const rows = await HealthSnapshot.aggregate([
    { $match: { recordedAt: { $gte: since }, healthStatus: { $in: ['Operational', 'Degraded'] } } },
    { $group: { _id: { $dateTrunc: { date: '$recordedAt', unit: 'hour' } }, avg: { $avg: '$responseTime' } } },
    { $sort: { _id: 1 } },
  ]);
  return { simulated: true, points: rows.map((r) => ({ time: r._id, avgResponseTime: Math.round(r.avg) })) };
}

module.exports = { activeIncidentCounts, overview, serviceHealth, recentIncidents, deploymentSummary, responseTrend };
