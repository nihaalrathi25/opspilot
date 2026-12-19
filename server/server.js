const env = require('./config/env');
const connectDB = require('./config/db');
const app = require('./app');
const engine = require('./simulation/simulationEngine');
const worker = require('./simulation/deploymentWorker');

async function main() {
  if (!env.jwtSecret || env.jwtSecret.length < 16) {
    throw new Error('JWT_SECRET must be set (at least 16 characters). See server/.env.example');
  }
  await connectDB(env.mongoUri);
  console.log('MongoDB connected');

  const resumed = await worker.recoverStuck();
  if (resumed) console.log(`Resumed ${resumed} in-progress simulated deployment(s)`);
  if (env.sim.enabled) {
    engine.start();
    console.log(`Simulation engine running (tick every ${env.sim.tickMs / 1000}s)`);
  }

  app.listen(env.port, () => console.log(`OpsPilot API listening on port ${env.port}`));
}

main().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});
