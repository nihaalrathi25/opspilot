const mongoose = require('mongoose');
const { EVENT_TYPES } = require('../utils/constants');

// One row of an incident's timeline. Append-only: we never edit or delete these.
const incidentEventSchema = new mongoose.Schema(
  {
    incident: { type: mongoose.Schema.Types.ObjectId, ref: 'Incident', required: true, index: true },
    eventType: { type: String, enum: EVENT_TYPES, required: true },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }, // null = system
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

incidentEventSchema.index({ incident: 1, createdAt: 1 });

module.exports = mongoose.model('IncidentEvent', incidentEventSchema);
