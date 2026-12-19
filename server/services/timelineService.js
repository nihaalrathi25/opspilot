const IncidentEvent = require('../models/IncidentEvent');

// Every timeline row is written through here, so the timeline is always produced by the backend.
// performedBy = null means "the system" (e.g. the simulation engine).
async function addEvent(incidentId, eventType, description, performedBy = null, metadata = {}) {
  return IncidentEvent.create({
    incident: incidentId,
    eventType,
    description,
    performedBy: performedBy ? performedBy._id || performedBy : null,
    metadata,
  });
}

async function getTimeline(incidentId) {
  return IncidentEvent.find({ incident: incidentId })
    .sort({ createdAt: 1, _id: 1 }) // chronological
    .populate('performedBy', 'name role')
    .lean();
}

module.exports = { addEvent, getTimeline };
