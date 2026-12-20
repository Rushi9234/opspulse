
import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';

const app = express();

// Add security-related HTTP headers.
app.use(helmet());

// Parse incoming JSON request bodies with a 10 KB limit.
app.use(express.json({ limit: '10kb' }));

// Parse URL-encoded request bodies.
app.use(express.urlencoded({ extended: true }));

// Parse cookies attached to incoming requests.
app.use(cookieParser());

// Log requests outside test environments.
if (process.env.NODE_ENV !== 'test') {
  app.use(
    morgan(
      process.env.NODE_ENV === 'production' ? 'combined' : 'dev'
    )
  );
}

// Basic health-check endpoint.
app.get('/api/health', (req, res) => {
  res.status(200).json({
    data: {
      service: 'OpsPulse API',
      status: 'healthy',
      timestamp: new Date().toISOString()
    },
    meta: {}
  });
});

export default app;
