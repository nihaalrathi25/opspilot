const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const { asyncHandler } = require('../utils/helpers');

// 1) AUTHENTICATION: who are you?  Reads "Authorization: Bearer <token>".
const authenticate = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new AppError(401, 'Authentication required');

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch (err) {
    throw new AppError(401, 'Invalid or expired token');
  }

  const user = await User.findById(payload.id);
  if (!user) throw new AppError(401, 'User no longer exists');
  req.user = user;
  next();
});

// 2) AUTHORIZATION: are you allowed?  authorize('admin', 'engineer') etc.
const authorize = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return next(new AppError(403, 'You do not have permission to perform this action'));
  }
  next();
};

module.exports = { authenticate, authorize };
