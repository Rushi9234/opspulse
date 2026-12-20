const errorHandler = (err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  const statusCode = err.statusCode || 500;
  const code = err.code || 'INTERNAL_ERROR';

  if (statusCode >= 500) {
    console.error(err);
  }

  res.status(statusCode).json({
    status: 'fail',
    code,
    message:
      statusCode >= 500
        ? 'An unexpected server error occurred'
        : err.message,
    details: err.details || [],
  });
};

export default errorHandler;