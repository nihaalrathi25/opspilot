const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const { asyncHandler, ok } = require('../utils/helpers');

// JWT = a signed string holding { id, role }. The server can verify it without storing sessions.
const signToken = (user) => jwt.sign({ id: user._id, role: user.role }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });

exports.register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;
  if (await User.findOne({ email })) throw new AppError(409, 'Email is already registered');
  // Role is ALWAYS viewer on self-registration. Only an admin can promote someone.
  const user = await User.create({ name, email, password, role: 'viewer' });
  ok(res, { token: signToken(user), user: user.toProfile() }, 'Registered', 201);
});

exports.login = asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email }).select('+password');
  // Same message for "no such user" and "wrong password" so attackers learn nothing.
  if (!user || !(await user.comparePassword(req.body.password))) throw new AppError(401, 'Invalid email or password');
  ok(res, { token: signToken(user), user: user.toProfile() }, 'Logged in');
});

// Tokens are stateless; the client discards its token. Endpoint exists so the API is symmetrical.
exports.logout = (req, res) => ok(res, null, 'Logged out');

exports.me = (req, res) => ok(res, { user: req.user.toProfile() });

exports.updateMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+password');
  if (req.body.name) user.name = req.body.name;
  if (req.body.password) user.password = req.body.password; // hashed by the model hook
  await user.save();
  ok(res, { user: user.toProfile() }, 'Profile updated');
});
