// Central place that reads environment variables.
// Everything else in the app imports from here instead of touching process.env.
require('dotenv').config();

const num = (value, fallback) => (value === undefined || value === '' ? fallback : Number(value));

module.exports = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: num(process.env.PORT, 5000),
  mongoUri: process.env.MONGO_URI,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
  // Comma separated list of allowed browser origins (CORS)
  clientUrls: (process.env.CLIENT_URL || 'http://localhost:5173').split(',').map((s) => s.trim()),
  sim: {
    enabled: process.env.SIMULATION_ENABLED !== 'false',
    tickMs: num(process.env.SIM_TICK_MS, 60000), // how often metrics are regenerated
    randomEvents: process.env.SIM_RANDOM_EVENTS === 'true', // spontaneous failures (off by default)
    deployPendingMs: num(process.env.SIM_DEPLOY_PENDING_MS, 3000),
    deployRunningMs: num(process.env.SIM_DEPLOY_RUNNING_MS, 8000),
    deployFailureRate: num(process.env.SIM_DEPLOY_FAILURE_RATE, 0.2),
  },
};
