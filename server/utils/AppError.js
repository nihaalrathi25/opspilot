// An error we throw on purpose (bad input, not found, forbidden...).
// The central error handler turns it into a clean JSON response.
class AppError extends Error {
  constructor(status, message, errors) {
    super(message);
    this.status = status;
    this.errors = errors;
    this.isOperational = true;
  }
}

module.exports = AppError;
