const Incident = require('../models/Incident');
const Service = require('../models/Service');
const Runbook = require('../models/Runbook');
const User = require('../models/User');
const Deployment = require('../models/Deployment');
const AppError = require('../utils/AppError');
const timeline = require('./timelineService');
const { INCIDENT_STATUSES } = require('../utils/constants');
const { escapeRegex } = require('../utils/helpers');

// What an automatic incident looks like for each kind of health problem.
const CONDITIONS = {
  DOWN: { severity: 'SEV-1', title: (s) => `${s.name} is down`, text: 'Service is not responding to health checks.' },
  HIGH_CPU: { severity: 'SEV-3', title: (s) => `High CPU utilization on ${s.name}`, text: 'CPU usage crossed the configured threshold.' },
  HIGH_MEMORY: { severity: 'SEV-3', title: (s) => `Memory utilization critical on ${s.name}`, text: 'Memory usage crossed the configured threshold.' },
  SLOW_RESPONSE: { severity: 'SEV-3', title: (s) => `Slow response times on ${s.name}`, text: 'Response time crossed the configured threshold.' },
};

// Allowed moves: forward through the lifecycle; Resolved may reopen; Closed is final.
function canTransition(from, to) {
  if (from === to || from === 'Closed') return false;
  if (from === 'Resolved') return to === 'Investigating' || to === 'Closed';
  return INCIDENT_STATUSES.indexOf(to) > INCIDENT_STATUSES.indexOf(from);
}

// Admins can touch anything. Engineers only incidents that are unassigned or assigned to them.
function assertCanModify(incident, user) {
  if (!user || user.role === 'admin') return;
  if (user.role === 'engineer' && (!incident.assignedTo || incident.assignedTo.equals(user._id))) return;
  throw new AppError(403, 'Only the assigned engineer or an admin can modify this incident');
}

async function findOrFail(id) {
  const incident = await Incident.findById(id);
  if (!incident) throw new AppError(404, 'Incident not found');
  return incident;
}

async function createIncident(data, user = null) {
  const service = await Service.findOne({ _id: data.service, archived: false });
  if (!service) throw new AppError(404, 'Service not found');

  // Duplicate protection for automatic incidents (same service + same condition while active).
  if (data.conditionKey) {
    const existing = await Incident.findOne({ service: service._id, conditionKey: data.conditionKey, isActive: true });
    if (existing) return { incident: existing, created: false };
  }
  if (data.deployment) {
    const dep = await Deployment.findById(data.deployment);
    if (!dep) throw new AppError(404, 'Deployment not found');
  }

  let incident;
  try {
    incident = await Incident.create({
      title: data.title,
      description: data.description,
      service: service._id,
      severity: data.severity,
      source: data.source || 'manual',
      conditionKey: data.conditionKey,
      deployment: data.deployment || null,
    });
  } catch (err) {
    if (err.code === 11000) {
      // Two creators raced; the unique index stopped the second one. Return the winner.
      const existing = await Incident.findOne({ service: service._id, conditionKey: data.conditionKey, isActive: true });
      if (existing) return { incident: existing, created: false };
    }
    throw err;
  }

  await timeline.addEvent(incident._id, 'incident_created', `Incident created (${incident.severity}, source: ${incident.source}).`, user, {
    severity: incident.severity,
    source: incident.source,
  });
  if (incident.deployment) {
    await timeline.addEvent(incident._id, 'deployment_linked', 'Incident linked to a deployment.', user, { deployment: incident.deployment });
  }
  return { incident, created: true };
}

// Called by the simulation engine when a service becomes Degraded or Down.
async function openFromHealth(service, condition) {
  const c = CONDITIONS[condition];
  if (!c) return null;
  const description = `${c.text} (simulated) CPU ${service.cpuUsage}%, memory ${service.memoryUsage}%, response ${service.responseTime} ms.`;
  const { incident } = await createIncident(
    { title: c.title(service), description, service: service._id, severity: c.severity, source: 'simulation', conditionKey: condition },
    null
  );
  return incident;
}

// Called when a service returns to Operational: note it on every active incident of that service.
async function recordRecovery(service) {
  const active = await Incident.find({ service: service._id, isActive: true });
  await Promise.all(
    active.map((i) =>
      timeline.addEvent(i._id, 'service_recovered', 'Service health returned to Operational (simulated).', null, { service: service._id })
    )
  );
  return active.length;
}

async function updateIncident(id, changes, user) {
  const incident = await findOrFail(id);
  assertCanModify(incident, user);
  const oldSeverity = incident.severity;
  ['title', 'description', 'severity', 'rootCause', 'resolutionNotes'].forEach((k) => {
    if (changes[k] !== undefined) incident[k] = changes[k];
  });
  await incident.save();
  if (incident.severity !== oldSeverity) {
    await timeline.addEvent(incident._id, 'severity_changed', `Severity changed from ${oldSeverity} to ${incident.severity}.`, user, {
      from: oldSeverity,
      to: incident.severity,
    });
  }
  return incident;
}

async function changeStatus(id, status, { resolutionNotes, rootCause } = {}, user) {
  const incident = await findOrFail(id);
  assertCanModify(incident, user);
  if (!canTransition(incident.status, status)) {
    throw new AppError(400, `Cannot move incident from ${incident.status} to ${status}`);
  }
  if (resolutionNotes !== undefined) incident.resolutionNotes = resolutionNotes;
  if (rootCause !== undefined) incident.rootCause = rootCause;
  if (status === 'Resolved' && !incident.resolutionNotes) {
    throw new AppError(400, 'Resolution notes are required to resolve an incident');
  }

  const from = incident.status;
  incident.status = status;
  if (status === 'Resolved') incident.resolvedAt = new Date();
  if (from === 'Resolved' && status === 'Investigating') incident.resolvedAt = null; // reopened
  await incident.save();

  let type = 'status_changed';
  let text = `Status changed from ${from} to ${status}.`;
  if (status === 'Investigating' && from === 'Open') {
    type = 'investigation_started';
    text = 'Investigation started.';
  } else if (status === 'Resolved') {
    type = 'incident_resolved';
    text = `Incident resolved. ${incident.resolutionNotes}`;
  }
  await timeline.addEvent(incident._id, type, text, user, { from, to: status });
  return incident;
}

async function assign(id, engineerId, user) {
  const incident = await findOrFail(id);
  const engineer = await User.findById(engineerId);
  if (!engineer || !['admin', 'engineer'].includes(engineer.role)) {
    throw new AppError(400, 'Assignee must be an admin or an engineer');
  }
  if (user.role !== 'admin') {
    // Engineers may only take an incident for themselves, and not steal one that is already assigned.
    if (!engineer._id.equals(user._id)) throw new AppError(403, 'Engineers can only assign incidents to themselves');
    if (incident.assignedTo && !incident.assignedTo.equals(user._id)) {
      throw new AppError(403, 'This incident is already assigned to someone else');
    }
  }
  incident.assignedTo = engineer._id;
  await incident.save();
  await timeline.addEvent(incident._id, 'engineer_assigned', `Assigned to ${engineer.name}.`, user, { assignedTo: engineer._id });
  return incident;
}

async function addNote(id, { eventType, description }, user) {
  const incident = await findOrFail(id);
  assertCanModify(incident, user);
  return timeline.addEvent(incident._id, eventType, description, user);
}

async function attachRunbook(id, runbookId, user) {
  const incident = await findOrFail(id);
  assertCanModify(incident, user);
  const runbook = await Runbook.findById(runbookId);
  if (!runbook) throw new AppError(404, 'Runbook not found');
  if (incident.runbooks.some((r) => r.runbook.equals(runbook._id))) {
    throw new AppError(409, 'Runbook is already attached to this incident');
  }
  incident.runbooks.push({ runbook: runbook._id, completedSteps: [] });
  await incident.save();
  await timeline.addEvent(incident._id, 'runbook_attached', `Runbook attached: ${runbook.title}.`, user, { runbook: runbook._id });
  return incident;
}

// Tick or untick one troubleshooting step of an attached runbook.
async function setStepCompleted(id, runbookId, stepId, completed, user) {
  const incident = await findOrFail(id);
  assertCanModify(incident, user);
  const progress = incident.runbooks.find((r) => r.runbook.equals(runbookId));
  if (!progress) throw new AppError(404, 'Runbook is not attached to this incident');
  const runbook = await Runbook.findById(runbookId);
  const step = runbook && runbook.steps.id(stepId);
  if (!step) throw new AppError(404, 'Step not found in this runbook');

  const already = progress.completedSteps.some((s) => s.stepId.equals(step._id));
  if (completed && !already) {
    progress.completedSteps.push({ stepId: step._id, completedBy: user._id, completedAt: new Date() });
    await timeline.addEvent(incident._id, 'runbook_step_completed', `Completed step ${step.order}: ${step.title}`, user, { runbook: runbook._id, step: step._id });
  } else if (!completed && already) {
    progress.completedSteps = progress.completedSteps.filter((s) => !s.stepId.equals(step._id));
    await timeline.addEvent(incident._id, 'runbook_step_reopened', `Reopened step ${step.order}: ${step.title}`, user, { runbook: runbook._id, step: step._id });
  }
  await incident.save();
  return incident;
}

function buildFilter(query) {
  const filter = {};
  if (query.status) filter.status = query.status;
  if (query.severity) filter.severity = query.severity;
  if (query.service) filter.service = query.service;
  if (query.assignedTo) filter.assignedTo = query.assignedTo;
  if (query.active === 'true') filter.isActive = true;
  if (query.search) {
    const re = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ title: re }, { description: re }];
  }
  return filter;
}

module.exports = {
  CONDITIONS,
  canTransition,
  createIncident,
  openFromHealth,
  recordRecovery,
  updateIncident,
  changeStatus,
  assign,
  addNote,
  attachRunbook,
  setStepCompleted,
  buildFilter,
};
