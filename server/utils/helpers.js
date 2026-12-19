// Wrap async controllers so thrown errors reach the central error handler.
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Consistent success response: { success, message, data, ...extra }
const ok = (res, data, message, status = 200, extra = {}) =>
  res.status(status).json({ success: true, message, data, ...extra });

// Read ?page=&limit= from the query string.
function parsePagination(query, defaultLimit = 10) {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || defaultLimit, 1), 100);
  return { page, limit, skip: (page - 1) * limit };
}

const pageInfo = (page, limit, total) => ({ page, limit, total, pages: Math.ceil(total / limit) || 1 });

// Make user text safe to use inside a RegExp (prevents regex injection).
const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Keep only the listed keys from an object.
const pick = (obj, keys) =>
  keys.reduce((acc, k) => (obj[k] !== undefined ? { ...acc, [k]: obj[k] } : acc), {});

module.exports = { asyncHandler, ok, parsePagination, pageInfo, escapeRegex, pick };
