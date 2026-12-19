const mongoose = require('mongoose');
const { ENVIRONMENTS, HEALTH_STATUSES, SCENARIOS } = require('../utils/constants');

const serviceSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Service name is required'], trim: true, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    environment: { type: String, enum: ENVIRONMENTS, default: 'Production' },
    serviceUrl: { type: String, trim: true, default: '' },
    owner: { type: String, trim: true, default: '' }, // owning team
    healthStatus: { type: String, enum: HEALTH_STATUSES, default: 'Operational' },
    cpuUsage: { type: Number, min: 0, max: 100, default: 30 },
    memoryUsage: { type: Number, min: 0, max: 100, default: 50 },
    responseTime: { type: Number, min: 0, default: 120 }, // ms
    healthCheckInterval: { type: Number, min: 5, default: 60 }, // seconds
    lastHealthCheck: { type: Date, default: Date.now },

    isPublic: { type: Boolean, default: true }, // only public services appear on /status
    maintainers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], // engineers allowed to edit
    archived: { type: Boolean, default: false }, // "delete" = archive, history is kept

    // Simulation-only fields: what "healthy" looks like and which failure is active.
    baseline: {
      cpu: { type: Number, default: 35 },
      memory: { type: Number, default: 50 },
      responseTime: { type: Number, default: 120 },
    },
    simulation: {
      scenario: { type: String, enum: [...SCENARIOS, null], default: null },
    },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// Same name may exist in different environments, but not twice in one (ignoring archived).
serviceSchema.index({ name: 1, environment: 1 }, { unique: true, partialFilterExpression: { archived: false } });

module.exports = mongoose.model('Service', serviceSchema);
