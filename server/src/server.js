
import 'dotenv/config';
import app from './app.js';

// Use the configured port, or default to 5000.
const PORT = process.env.PORT || 5000;

// Start the Express HTTP server.
const server = app.listen(PORT, () => {
  console.log(`OpsPulse API running at http://localhost:${PORT}`);
});

// Handle unexpected promise rejections.
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection:', reason);

  server.close(() => {
    process.exit(1);
  });
});
