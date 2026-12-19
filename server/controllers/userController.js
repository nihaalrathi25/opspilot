const User = require('../models/User');
const AppError = require('../utils/AppError');
const { asyncHandler, ok } = require('../utils/helpers');

exports.list = asyncHandler(async (req, res) => {
  const filter = req.query.role ? { role: req.query.role } : {};
  const users = await User.find(filter).sort({ name: 1 }).select('name email role createdAt');
  ok(res, { users });
});

exports.setRole = asyncHandler(async (req, res) => {
  if (String(req.user._id) === req.params.id) throw new AppError(400, 'You cannot change your own role');
  const user = await User.findById(req.params.id);
  if (!user) throw new AppError(404, 'User not found');
  user.role = req.body.role;
  await user.save();
  ok(res, { user: user.toProfile() }, 'Role updated');
});
