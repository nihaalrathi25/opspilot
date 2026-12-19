const Incident = require('../models/Incident');
const AppError = require('../utils/AppError');
const incidents = require('../services/incidentService');
const timeline = require('../services/timelineService');
const { asyncHandler, ok, parsePagination, pageInfo, pick } = require('../utils/helpers');

exports.create = asyncHandler(async (req, res) => {
  const { incident, created } = await incidents.createIncident(
    { ...pick(req.body, ['title', 'description', 'service', 'severity', 'deployment']), source: 'manual' },
    req.user
  );
  ok(res, { incident, created }, 'Incident created', 201);
});

exports.list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const filter = incidents.buildFilter(req.query);
  const [rows, total] = await Promise.all([
    Incident.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('service', 'name environment').populate('assignedTo', 'name').lean(),
    Incident.countDocuments(filter),
  ]);
  ok(res, { incidents: rows }, undefined, 200, { pagination: pageInfo(page, limit, total) });
});

exports.get = asyncHandler(async (req, res) => {
  const incident = await Incident.findById(req.params.id)
    .populate('service')
    .populate('assignedTo', 'name email role')
    .populate('deployment', 'version status environment')
    .populate('runbooks.runbook')
    .lean();
  if (!incident) throw new AppError(404, 'Incident not found');
  const events = await timeline.getTimeline(incident._id);
  ok(res, { incident, events });
});

exports.update = asyncHandler(async (req, res) => {
  const incident = await incidents.updateIncident(req.params.id, req.body, req.user);
  ok(res, { incident }, 'Incident updated');
});

exports.setStatus = asyncHandler(async (req, res) => {
  const incident = await incidents.changeStatus(req.params.id, req.body.status, pick(req.body, ['resolutionNotes', 'rootCause']), req.user);
  ok(res, { incident }, `Status changed to ${incident.status}`);
});

exports.assign = asyncHandler(async (req, res) => {
  const incident = await incidents.assign(req.params.id, req.body.assignedTo, req.user);
  ok(res, { incident }, 'Incident assigned');
});

exports.addEvent = asyncHandler(async (req, res) => {
  const event = await incidents.addNote(req.params.id, req.body, req.user);
  ok(res, { event }, 'Note added', 201);
});

exports.attachRunbook = asyncHandler(async (req, res) => {
  const incident = await incidents.attachRunbook(req.params.id, req.body.runbookId, req.user);
  ok(res, { incident }, 'Runbook attached');
});

exports.toggleStep = asyncHandler(async (req, res) => {
  const { id, runbookId, stepId } = req.params;
  const incident = await incidents.setStepCompleted(id, runbookId, stepId, req.body.completed, req.user);
  ok(res, { incident }, 'Step updated');
});
