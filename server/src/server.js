
import app from './app.js';
import { connectDB } from './config/db.js';
import { env } from './config/env.js';

async function startServer() {
  await connectDB();

  const server = app.listen(env.PORT, () => {
    console.log(`OpsPulse API running at http://localhost:${env.PORT}`);
  });

  // Handle unexpected promise rejections.
  process.on('unhandledRejection', (reason) => {
    console.error('Unhandled promise rejection:', reason);

    server.close(() => {
      process.exit(1);
    });
  });
}

startServer().catch((error) => {
  console.error('Failed to start OpsPulse API:', error);
  process.exit(1);
});
