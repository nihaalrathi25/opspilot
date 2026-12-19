const mongoose = require('mongoose');
const { HEALTH_STATUSES } = require('../utils/constants');

// One simulated health reading. This history powers response-time trends and availability.
const healthSnapshotSchema = new mongoose.Schema({
  service: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', required: true },
  healthStatus: { type: String, enum: HEALTH_STATUSES, required: true },
  responseTime: { type: Number, default: 0 },
  cpuUsage: { type: Number, default: 0 },
  memoryUsage: { type: Number, default: 0 },
  recordedAt: { type: Date, default: Date.now },
  simulated: { type: Boolean, default: true },
});

healthSnapshotSchema.index({ service: 1, recordedAt: 1 });
// Auto-delete readings older than 30 days so the collection cannot grow forever.
healthSnapshotSchema.index({ recordedAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

module.exports = mongoose.model('HealthSnapshot', healthSnapshotSchema);
