// Configurable limits used by the simulation engine to decide a service is unhealthy.
// Override with environment variables (see .env.example).
const num = (v, d) => (v === undefined || v === '' ? d : Number(v));

module.exports = {
  cpu: num(process.env.SIM_CPU_THRESHOLD, 85), // % -> Degraded
  memory: num(process.env.SIM_MEMORY_THRESHOLD, 90), // % -> Degraded
  responseTime: num(process.env.SIM_RESPONSE_THRESHOLD, 1500), // ms -> Degraded
  drift: 0.35, // how fast metrics move toward their target each tick (0-1)
  randomFailureChance: 0.01, // per service per tick, only if SIM_RANDOM_EVENTS=true
  randomRecoveryChance: 0.15, // per tick for services with an active random failure
};
