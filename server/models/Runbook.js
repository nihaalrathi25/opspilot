const mongoose = require('mongoose');
const { SEVERITIES } = require('../utils/constants');

// Each step gets its own _id so an incident can say "step X is done".
const stepSchema = new mongoose.Schema({
  order: { type: Number, required: true },
  title: { type: String, required: [true, 'Step title is required'], trim: true, maxlength: 160 },
  instruction: { type: String, trim: true, maxlength: 1000, default: '' },
});

const runbookSchema = new mongoose.Schema(
  {
    title: { type: String, required: [true, 'Title is required'], trim: true, maxlength: 160 },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
    category: { type: String, trim: true, default: 'General' },
    service: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', default: null },
    severity: { type: String, enum: SEVERITIES, default: 'SEV-3' },
    steps: [stepSchema],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

runbookSchema.index({ title: 'text' });

module.exports = mongoose.model('Runbook', runbookSchema);
