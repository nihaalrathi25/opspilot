const { validationResult } = require('express-validator');
const AppError = require('../utils/AppError');

// Runs after express-validator chains; turns failures into one 400 error.
module.exports = (req, res, next) => {
  const result = validationResult(req);
  if (result.isEmpty()) return next();
  const errors = result.array().map((e) => ({ field: e.path, message: e.msg }));
  next(new AppError(400, errors[0].message || 'Validation failed', errors));
};
