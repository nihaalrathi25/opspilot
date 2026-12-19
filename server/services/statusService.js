const Service = require('../models/Service');
const Incident = require('../models/Incident');
const Maintenance = require('../models/Maintenance');

// PUBLIC data only. Every query below selects an explicit allow-list of fields,
// so user info (assignees, emails), notes, root causes and URLs can never leak.

function overallStatus(services) {
  const total = services.length;
  const down = services.filter((s) => s.status === 'Down').length;
  const degraded = services.filter((s) => s.status === 'Degraded').length;
  const maintenance = services.filter((s) => s.status === 'Maintenance').length;
  if (down > 0) {
    return down * 2 >= total
      ? { code: 'major_outage', label: 'Major service disruption' }
      : { code: 'partial_outage', label: 'Partial service disruption' };
  }
  if (degraded > 0) return { code: 'partial_outage', label: 'Partial service disruption' };
  if (maintenance > 0) return { code: 'maintenance', label: 'Scheduled maintenance' };
  return { code: 'operational', label: 'All systems operational' };
}

async function publicServiceIds() {
  const rows = await Service.find({ archived: false, isPublic: true }).select('_id').lean();
  return rows.map((r) => r._id);
}

async function publicIncidents() {
  const ids = await publicServiceIds();
  const since = new Date(Date.now() - 30 * 86400000);
  const rows = await Incident.find({
    service: { $in: ids },
    $or: [{ isActive: true }, { resolvedAt: { $gte: since } }],
  })
    .sort({ createdAt: -1 })
    .limit(50)
    .select('title status severity service createdAt resolvedAt isActive')
    .populate('service', 'name')
    .lean();

  const shape = (i) => ({
    id: i._id,
    title: i.title,
    status: i.status,
    severity: i.severity,
    serviceName: i.service ? i.service.name : null,
    createdAt: i.createdAt,
    resolvedAt: i.resolvedAt,
  });
  return {
    active: rows.filter((i) => i.isActive).map(shape),
    recentlyResolved: rows.filter((i) => !i.isActive).slice(0, 10).map(shape),
  };
}

async function publicStatus() {
  const docs = await Service.find({ archived: false, isPublic: true })
    .sort({ name: 1 })
    .select('name description environment healthStatus lastHealthCheck')
    .lean();
  const services = docs.map((s) => ({
    id: s._id,
    name: s.name,
    description: s.description,
    environment: s.environment,
    status: s.healthStatus,
    lastChecked: s.lastHealthCheck,
  }));

  const now = new Date();
  const maint = await Maintenance.find({ isPublic: true, endsAt: { $gte: now } })
    .sort({ startsAt: 1 })
    .select('title description startsAt endsAt services')
    .populate('services', 'name')
    .lean();

  const { active, recentlyResolved } = await publicIncidents();
  return {
    simulated: true,
    notice: 'Demo environment: all service metrics on this page are simulated.',
    overall: overallStatus(services),
    services,
    activeIncidents: active,
    recentlyResolvedIncidents: recentlyResolved,
    maintenance: maint.map((m) => ({
      id: m._id,
      title: m.title,
      description: m.description,
      startsAt: m.startsAt,
      endsAt: m.endsAt,
      services: (m.services || []).map((s) => s.name),
    })),
    updatedAt: now,
  };
}

module.exports = { overallStatus, publicStatus, publicIncidents };
