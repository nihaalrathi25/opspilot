const Service = require('../models/Service');
const Incident = require('../models/Incident');
const Deployment = require('../models/Deployment');
const AppError = require('../utils/AppError');
const engine = require('../simulation/simulationEngine');
const dashboard = require('../services/dashboardService');
const { asyncHandler, ok, parsePagination, pageInfo, escapeRegex, pick } = require('../utils/helpers');

const EDITABLE = ['name', 'description', 'environment', 'serviceUrl', 'owner', 'healthCheckInterval', 'isPublic'];

// Admin: any service. Engineer: only services they maintain.
function assertCanManage(service, user) {
  if (user.role === 'admin') return;
  if (user.role === 'engineer' && service.maintainers.some((m) => m.equals(user._id))) return;
  throw new AppError(403, 'You can only manage services you maintain');
}

async function findActive(id) {
  const service = await Service.findOne({ _id: id, archived: false });
  if (!service) throw new AppError(404, 'Service not found');
  return service;
}

exports.create = asyncHandler(async (req, res) => {
  const service = await Service.create({ ...pick(req.body, EDITABLE), maintainers: [req.user._id] });
  ok(res, { service }, 'Service created', 201);
});

exports.list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, 12);
  const filter = { archived: false };
  if (req.query.environment) filter.environment = req.query.environment;
  if (req.query.healthStatus) filter.healthStatus = req.query.healthStatus;
  if (req.query.search) filter.name = new RegExp(escapeRegex(req.query.search), 'i');

  const [services, total] = await Promise.all([
    Service.find(filter).sort({ name: 1 }).skip(skip).limit(limit).lean(),
    Service.countDocuments(filter),
  ]);
  const counts = await dashboard.activeIncidentCounts(services.map((s) => s._id));
  const data = services.map((s) => ({ ...s, activeIncidentCount: counts[String(s._id)] || 0 }));
  ok(res, { services: data }, undefined, 200, { pagination: pageInfo(page, limit, total) });
});

exports.get = asyncHandler(async (req, res) => {
  const service = await findActive(req.params.id);
  const [incidents, deployments] = await Promise.all([
    Incident.find({ service: service._id }).sort({ createdAt: -1 }).limit(10).populate('assignedTo', 'name').lean(),
    Deployment.find({ service: service._id }).sort({ createdAt: -1 }).limit(10).lean(),
  ]);
  ok(res, { service, incidents, deployments });
});

exports.update = asyncHandler(async (req, res) => {
  const service = await findActive(req.params.id);
  assertCanManage(service, req.user);
  Object.assign(service, pick(req.body, EDITABLE));
  await service.save();
  ok(res, { service }, 'Service updated');
});

exports.setHealth = asyncHandler(async (req, res) => {
  const service = await findActive(req.params.id);
  assertCanManage(service, req.user);
  const updated = await engine.overrideHealth(service, req.body.healthStatus);
  ok(res, { service: updated }, 'Health updated');
});

// "Delete" = archive. Blocked while the service still has active incidents or running deployments.
exports.remove = asyncHandler(async (req, res) => {
  const service = await findActive(req.params.id);
  const [activeIncidents, openDeployments] = await Promise.all([
    Incident.countDocuments({ service: service._id, isActive: true }),
    Deployment.countDocuments({ service: service._id, status: { $in: ['Pending', 'Running'] } }),
  ]);
  if (activeIncidents || openDeployments) {
    throw new AppError(409, `Cannot delete: ${activeIncidents} active incident(s) and ${openDeployments} in-progress deployment(s) depend on this service`);
  }
  service.archived = true;
  await service.save();
  ok(res, null, 'Service archived (history is kept for analytics)');
});
