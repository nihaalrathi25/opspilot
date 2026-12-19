const Runbook = require('../models/Runbook');
const AppError = require('../utils/AppError');
const { asyncHandler, ok, parsePagination, pageInfo, escapeRegex, pick } = require('../utils/helpers');

// Give every step an "order" number from its position in the array.
const numberSteps = (steps = []) =>
  steps.map((s, i) => ({ ...(s._id ? { _id: s._id } : {}), order: i + 1, title: s.title, instruction: s.instruction || '' }));

const FIELDS = ['title', 'description', 'category', 'service', 'severity'];

exports.create = asyncHandler(async (req, res) => {
  const data = pick(req.body, FIELDS);
  if (!data.service) delete data.service;
  const runbook = await Runbook.create({ ...data, steps: numberSteps(req.body.steps), createdBy: req.user._id });
  ok(res, { runbook }, 'Runbook created', 201);
});

exports.list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, 12);
  const filter = {};
  if (req.query.search) filter.title = new RegExp(escapeRegex(req.query.search), 'i');
  if (req.query.category) filter.category = req.query.category;
  if (req.query.service) filter.service = req.query.service;
  // relatedTo=<serviceId>: runbooks for that service plus general ones (used to suggest runbooks on an incident)
  if (req.query.relatedTo) filter.$or = [{ service: req.query.relatedTo }, { service: null }];

  const [runbooks, total] = await Promise.all([
    Runbook.find(filter).sort({ title: 1 }).skip(skip).limit(limit).populate('service', 'name').populate('createdBy', 'name').lean(),
    Runbook.countDocuments(filter),
  ]);
  ok(res, { runbooks }, undefined, 200, { pagination: pageInfo(page, limit, total) });
});

exports.get = asyncHandler(async (req, res) => {
  const runbook = await Runbook.findById(req.params.id).populate('service', 'name').populate('createdBy', 'name').lean();
  if (!runbook) throw new AppError(404, 'Runbook not found');
  ok(res, { runbook });
});

exports.update = asyncHandler(async (req, res) => {
  const runbook = await Runbook.findById(req.params.id);
  if (!runbook) throw new AppError(404, 'Runbook not found');
  if (req.user.role !== 'admin' && !runbook.createdBy.equals(req.user._id)) {
    throw new AppError(403, 'Only the author or an admin can edit this runbook');
  }
  Object.assign(runbook, pick(req.body, FIELDS));
  if (!req.body.service) runbook.service = null;
  if (req.body.steps) runbook.steps = numberSteps(req.body.steps);
  await runbook.save();
  ok(res, { runbook }, 'Runbook updated');
});

exports.remove = asyncHandler(async (req, res) => {
  const runbook = await Runbook.findById(req.params.id);
  if (!runbook) throw new AppError(404, 'Runbook not found');
  if (req.user.role !== 'admin' && !runbook.createdBy.equals(req.user._id)) {
    throw new AppError(403, 'Only the author or an admin can delete this runbook');
  }
  await runbook.deleteOne();
  ok(res, null, 'Runbook deleted');
});
