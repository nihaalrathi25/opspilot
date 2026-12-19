const Deployment = require('../models/Deployment');
const Incident = require('../models/Incident');
const AppError = require('../utils/AppError');
const deployments = require('../services/deploymentService');
const worker = require('../simulation/deploymentWorker');
const { asyncHandler, ok, parsePagination, pageInfo, pick } = require('../utils/helpers');

exports.create = asyncHandler(async (req, res) => {
  const data = pick(req.body, ['service', 'version', 'environment', 'branch', 'commitHash', 'notes']);
  const dep = await worker.launch(data, req.user); // creates Pending, then the server advances it
  ok(res, { deployment: dep }, 'Deployment created (simulated)', 201);
});

exports.list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const filter = deployments.buildFilter(req.query);
  const [rows, total] = await Promise.all([
    Deployment.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('service', 'name environment').populate('triggeredBy', 'name').lean(),
    Deployment.countDocuments(filter),
  ]);
  ok(res, { deployments: rows }, undefined, 200, { pagination: pageInfo(page, limit, total) });
});

exports.get = asyncHandler(async (req, res) => {
  const deployment = await Deployment.findById(req.params.id).populate('service', 'name environment').populate('triggeredBy', 'name').lean();
  if (!deployment) throw new AppError(404, 'Deployment not found');
  // "Compare deployment history": the previous release of the same service, plus linked incidents.
  const [previous, linkedIncidents] = await Promise.all([
    Deployment.findOne({ service: deployment.service._id, createdAt: { $lt: deployment.createdAt } }).sort({ createdAt: -1 }).lean(),
    Incident.find({ deployment: deployment._id }).select('title severity status createdAt').lean(),
  ]);
  ok(res, { deployment, previous, incidents: linkedIncidents });
});

exports.setStatus = asyncHandler(async (req, res) => {
  const dep = await deployments.setStatus(req.params.id, req.body.status, { failureReason: req.body.failureReason });
  ok(res, { deployment: dep }, `Deployment ${dep.status}`);
});

exports.rollback = asyncHandler(async (req, res) => {
  const dep = await deployments.rollback(req.params.id);
  ok(res, { deployment: dep }, 'Rollback recorded');
});

exports.createIncident = asyncHandler(async (req, res) => {
  const { incident, created } = await deployments.createIncidentFromDeployment(req.params.id, req.user);
  ok(res, { incident, created }, created ? 'Incident created' : 'An active incident already exists', created ? 201 : 200);
});
