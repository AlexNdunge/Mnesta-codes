// Express 4 doesn't catch errors thrown inside async route handlers (the
// request would just hang). This forwards them to the JSON error handler.
module.exports = function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
};
