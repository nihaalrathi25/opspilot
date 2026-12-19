const Maintenance = require('../models/Maintenance');
const AppError = require('../utils/AppError');
const status = require('../services/statusService');
const { asyncHandler, ok } = require('../utils/helpers');

// ---- Public (no login) ----
exports.status = asyncHandler(async (req, res) => ok(res, await status.publicStatus()));
exports.incidents = asyncHandler(async (req, res) => ok(res, await status.publicIncidents()));

// ---- Maintenance announcements (admin only, mounted under /api/maintenance) ----
exports.listMaintenance = asyncHandler(async (req, res) => {
  const items = await Maintenance.find().sort({ startsAt: -1 }).limit(50).populate('services', 'name').lean();
  ok(res, { maintenance: items });
});

exports.createMaintenance = asyncHandler(async (req, res) => {
  const { title, description, startsAt, endsAt, services } = req.body;
  if (new Date(endsAt) <= new Date(startsAt)) throw new AppError(400, 'endsAt must be after startsAt');
  const item = await Maintenance.create({ title, description, startsAt, endsAt, services: services || [], createdBy: req.user._id });
  ok(res, { maintenance: item }, 'Maintenance scheduled', 201);
});

exports.removeMaintenance = asyncHandler(async (req, res) => {
  await Maintenance.findByIdAndDelete(req.params.id);
  ok(res, null, 'Maintenance removed');
});
