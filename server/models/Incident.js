const mongoose = require('mongoose');
const { SEVERITIES, INCIDENT_STATUSES, INCIDENT_SOURCES } = require('../utils/constants');

const completedStepSchema = new mongoose.Schema(
  {
    stepId: { type: mongoose.Schema.Types.ObjectId, required: true },
    completedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    completedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

// Progress through ONE attached runbook: which steps this incident's engineers have ticked.
const runbookProgressSchema = new mongoose.Schema(
  {
    runbook: { type: mongoose.Schema.Types.ObjectId, ref: 'Runbook', required: true },
    completedSteps: [completedStepSchema],
  },
  { _id: false }
);

const incidentSchema = new mongoose.Schema(
  {
    title: { type: String, required: [true, 'Title is required'], trim: true, maxlength: 160 },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    service: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', required: true },
    severity: { type: String, enum: SEVERITIES, default: 'SEV-3' },
    status: { type: String, enum: INCIDENT_STATUSES, default: 'Open' },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    source: { type: String, enum: INCIDENT_SOURCES, default: 'manual' },
    // Set only for automatic incidents (e.g. HIGH_CPU). Used to prevent duplicates.
    conditionKey: { type: String },
    isActive: { type: Boolean, default: true }, // true until Resolved/Closed (kept in sync below)
    rootCause: { type: String, trim: true, default: '' },
    resolutionNotes: { type: String, trim: true, default: '' },
    deployment: { type: mongoose.Schema.Types.ObjectId, ref: 'Deployment', default: null },
    runbooks: [runbookProgressSchema],
    resolvedAt: { type: Date, default: null },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

incidentSchema.pre('save', function syncActive(next) {
  this.isActive = !['Resolved', 'Closed'].includes(this.status);
  next();
});

incidentSchema.index({ status: 1, severity: 1 });
incidentSchema.index({ service: 1, createdAt: -1 });
// The database itself guarantees: only ONE active incident per service + condition.
incidentSchema.index(
  { service: 1, conditionKey: 1 },
  { unique: true, partialFilterExpression: { isActive: true, conditionKey: { $type: 'string' } } }
);

module.exports = mongoose.model('Incident', incidentSchema);
