const mongoose = require('mongoose');
const { ENVIRONMENTS, DEPLOYMENT_STATUSES } = require('../utils/constants');

// One line of the deployment's own event log (created, running, failed, rolled_back...).
const deploymentEventSchema = new mongoose.Schema(
  {
    type: { type: String, required: true },
    message: { type: String, required: true },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const deploymentSchema = new mongoose.Schema(
  {
    service: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', required: true },
    version: { type: String, required: [true, 'Version is required'], trim: true, maxlength: 40 },
    environment: { type: String, enum: ENVIRONMENTS, required: true },
    status: { type: String, enum: DEPLOYMENT_STATUSES, default: 'Pending' },
    branch: { type: String, trim: true, default: 'main' },
    commitHash: { type: String, trim: true, default: '' },
    triggeredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    notes: { type: String, trim: true, maxlength: 1000, default: '' },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    rolledBackAt: { type: Date, default: null },
    failureReason: { type: String, default: '' },
    // For simulation: force the result ('success' | 'failure'); null = decided randomly.
    plannedOutcome: { type: String, enum: ['success', 'failure', null], default: null },
    events: [deploymentEventSchema],
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

deploymentSchema.index({ service: 1, createdAt: -1 });
deploymentSchema.index({ status: 1 });

module.exports = mongoose.model('Deployment', deploymentSchema);
