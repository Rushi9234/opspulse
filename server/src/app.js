
import { env } from './config/env.js';
import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import errorHandler from './middleware/errorHandler.js';
import AppError from './utils/AppError.js';

const app = express();
const requestBodyErrorMappings = new Map([
  ['entity.parse.failed', { statusCode: 400, code: 'VALIDATION_ERROR' }],
  ['request.aborted', { statusCode: 400, code: 'VALIDATION_ERROR' }],
  ['request.size.invalid', { statusCode: 400, code: 'VALIDATION_ERROR' }],
  ['entity.too.large', { statusCode: 413, code: 'REQUEST_TOO_LARGE' }],
  ['charset.unsupported', { statusCode: 415, code: 'UNSUPPORTED_MEDIA_TYPE' }],
  ['encoding.unsupported', { statusCode: 415, code: 'UNSUPPORTED_MEDIA_TYPE' }],
]);

// Add security-related HTTP headers.
app.use(helmet());

// Parse incoming JSON request bodies with a 10 KB limit.
app.use(express.json({ limit: '10kb' }));

// Parse URL-encoded request bodies.
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

// Parse cookies attached to incoming requests.
app.use(cookieParser());

// Log requests outside test environments.
if (env.NODE_ENV !== 'test') {
  app.use(
    morgan(
      env.NODE_ENV === 'production' ? 'combined' : 'dev'
    )
  );
}

// Basic health-check endpoint.
app.get('/api/v1/health', (req, res) => {
  res.status(200).json({
    data: {
      service: 'OpsPulse API',
      status: 'healthy',
      timestamp: new Date().toISOString()
    },
    meta: {}
  });
});

// Convert request body parser errors to the API's validation error format.
app.use((err, req, res, next) => {
  const mapping = requestBodyErrorMappings.get(err.type);

  if (!mapping) {
    return next(err);
  }

  return next(
    new AppError(
      'Request body is invalid',
      mapping.statusCode,
      mapping.code,
      [{ field: 'body', message: err.message }]
    )
  );
});

// Route misses flow through the same error response as other failures.
app.use((req, res, next) => {
  next(new AppError('Route not found', 404, 'NOT_FOUND'));
});

app.use(errorHandler);

export default app;
