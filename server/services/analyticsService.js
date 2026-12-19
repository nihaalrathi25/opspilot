const Incident = require('../models/Incident');
const Deployment = require('../models/Deployment');
const Service = require('../models/Service');
const HealthSnapshot = require('../models/HealthSnapshot');

const round = (v, d = 2) => (v === null || v === undefined ? null : Math.round(v * 10 ** d) / 10 ** d);

// Deployment success rate = Successful / Completed x 100.
// "Completed" = Successful + Failed + Rolled Back (Pending/Running are not finished yet).
// Returns null (not 0) when nothing has completed, so the UI can say "no data".
function successRate(successful, failed, rolledBack) {
  const completed = successful + failed + rolledBack;
  return completed === 0 ? null : round((successful / completed) * 100);
}

async function incidentStats({ months = 6 } = {}) {
  const [total, resolved, bySeverity, byService, mttr, byMonth] = await Promise.all([
    Incident.countDocuments(),
    Incident.countDocuments({ resolvedAt: { $ne: null } }),
    Incident.aggregate([{ $group: { _id: '$severity', count: { $sum: 1 } } }]),
    Incident.aggregate([
      { $group: { _id: '$service', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $lookup: { from: 'services', localField: '_id', foreignField: '_id', as: 's' } },
      { $unwind: '$s' },
      { $project: { _id: 0, serviceId: '$_id', name: '$s.name', environment: '$s.environment', count: 1 } },
    ]),
    // MTTR = average of (resolvedAt - createdAt) over incidents that have been resolved.
    Incident.aggregate([
      { $match: { resolvedAt: { $ne: null } } },
      { $group: { _id: null, avgMs: { $avg: { $subtract: ['$resolvedAt', '$createdAt'] } } } },
    ]),
    Incident.aggregate([{ $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, count: { $sum: 1 } } }]),
  ]);

  // Fill in months with zero incidents so the chart has no gaps.
  const counts = Object.fromEntries(byMonth.map((m) => [m._id, m.count]));
  const monthly = [];
  const now = new Date();
  for (let i = months - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    monthly.push({ month: key, count: counts[key] || 0 });
  }

  const severityCounts = Object.fromEntries(bySeverity.map((s) => [s._id, s.count]));
  return {
    totalIncidents: total,
    resolvedIncidents: resolved,
    mttrMinutes: mttr.length ? round(mttr[0].avgMs / 60000, 1) : null, // null = nothing resolved yet
    bySeverity: ['SEV-1', 'SEV-2', 'SEV-3', 'SEV-4'].map((s) => ({ severity: s, count: severityCounts[s] || 0 })),
    byService,
    mostAffectedServices: byService.slice(0, 5),
    byMonth: monthly,
  };
}

async function deploymentStats() {
  const rows = await Deployment.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]);
  const c = Object.fromEntries(rows.map((r) => [r._id, r.count]));
  const counts = { Pending: 0, Running: 0, Successful: 0, Failed: 0, 'Rolled Back': 0, ...c };
  return {
    total: rows.reduce((n, r) => n + r.count, 0),
    counts,
    completed: counts.Successful + counts.Failed + counts['Rolled Back'],
    successRate: successRate(counts.Successful, counts.Failed, counts['Rolled Back']),
  };
}

/*
 * Availability assumptions (also returned to the UI):
 *  - Each HealthSnapshot is the service state from its timestamp until the next snapshot;
 *    the latest snapshot stays in effect until "now".
 *  - Window = last N days, but not earlier than the service's first snapshot.
 *  - Downtime = time in "Down". Degraded counts as available.
 *  - Maintenance time is removed from the window (planned work is not downtime).
 *  - availability % = (1 - downtime / (window - maintenance)) x 100
 */
async function availability({ days = 7 } = {}) {
  const end = new Date();
  const start = new Date(end.getTime() - days * 86400000);
  const services = await Service.find({ archived: false }).select('name environment').lean();

  const rows = await Promise.all(
    services.map(async (svc) => {
      const [before, inside] = await Promise.all([
        HealthSnapshot.findOne({ service: svc._id, recordedAt: { $lt: start } }).sort({ recordedAt: -1 }).lean(),
        HealthSnapshot.find({ service: svc._id, recordedAt: { $gte: start } }).sort({ recordedAt: 1 }).lean(),
      ]);
      const points = before ? [{ ...before, recordedAt: start }, ...inside] : inside;
      if (!points.length) return { serviceId: svc._id, name: svc.name, environment: svc.environment, availability: null, downtimeMinutes: 0, observedMinutes: 0 };

      let down = 0;
      let maintenance = 0;
      points.forEach((p, i) => {
        const next = i + 1 < points.length ? points[i + 1].recordedAt : end;
        const duration = new Date(next).getTime() - new Date(p.recordedAt).getTime();
        if (p.healthStatus === 'Down') down += duration;
        if (p.healthStatus === 'Maintenance') maintenance += duration;
      });
      const observed = end.getTime() - new Date(points[0].recordedAt).getTime() - maintenance;
      return {
        serviceId: svc._id,
        name: svc.name,
        environment: svc.environment,
        availability: observed > 0 ? round((1 - down / observed) * 100, 3) : null,
        downtimeMinutes: round(down / 60000, 1),
        observedMinutes: round(observed / 60000, 1),
      };
    })
  );

  return {
    simulated: true,
    windowDays: days,
    services: rows,
    assumptions: [
      'Availability is computed from SIMULATED health snapshots, not real infrastructure.',
      'Each snapshot is the service state until the next snapshot; the latest one lasts until now.',
      'Only time spent Down counts as downtime. Degraded time counts as available.',
      'Maintenance time is excluded from the observation window.',
    ],
  };
}

async function overview() {
  const [incidentData, deploymentData, avail] = await Promise.all([incidentStats(), deploymentStats(), availability()]);
  const measured = avail.services.filter((s) => s.availability !== null);
  return {
    totalIncidents: incidentData.totalIncidents,
    resolvedIncidents: incidentData.resolvedIncidents,
    mttrMinutes: incidentData.mttrMinutes,
    deploymentSuccessRate: deploymentData.successRate,
    averageAvailability: measured.length ? round(measured.reduce((n, s) => n + s.availability, 0) / measured.length, 3) : null,
    mostAffectedServices: incidentData.mostAffectedServices,
  };
}

module.exports = { successRate, incidentStats, deploymentStats, availability, overview };
