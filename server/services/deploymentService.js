const Deployment = require('../models/Deployment');
const Service = require('../models/Service');
const Incident = require('../models/Incident');
const AppError = require('../utils/AppError');
const incidents = require('./incidentService');
const timeline = require('./timelineService');
const { escapeRegex } = require('../utils/helpers');

const TRANSITIONS = {
  Pending: ['Running', 'Failed'],
  Running: ['Successful', 'Failed'],
  Failed: ['Rolled Back'], // rollback is only for failed deployments
  Successful: [],
  'Rolled Back': [],
};

async function findOrFail(id) {
  const dep = await Deployment.findById(id);
  if (!dep) throw new AppError(404, 'Deployment not found');
  return dep;
}

// NOTE: this only creates a *record*. OpsPilot never deploys real code anywhere.
async function create(data, user) {
  const service = await Service.findOne({ _id: data.service, archived: false });
  if (!service) throw new AppError(404, 'Service not found');
  return Deployment.create({
    service: service._id,
    version: data.version,
    environment: data.environment || service.environment,
    branch: data.branch || 'main',
    commitHash: data.commitHash || '',
    notes: data.notes || '',
    plannedOutcome: data.plannedOutcome || null,
    triggeredBy: user ? user._id : null,
    events: [{ type: 'created', message: `Deployment of ${service.name} v${data.version} created (simulated).` }],
  });
}

async function setStatus(id, status, { failureReason, note } = {}) {
  const dep = await findOrFail(id);
  if (!(TRANSITIONS[dep.status] || []).includes(status)) {
    throw new AppError(400, `Cannot move deployment from ${dep.status} to ${status}`);
  }
  const now = new Date();
  dep.status = status;
  if (status === 'Running') dep.startedAt = now;
  if (status === 'Successful' || status === 'Failed') dep.completedAt = now;
  if (status === 'Failed') dep.failureReason = failureReason || 'Simulated deployment failure';
  if (status === 'Rolled Back') dep.rolledBackAt = now;

  const messages = {
    Running: 'Deployment started.',
    Successful: 'Deployment completed successfully.',
    Failed: `Deployment failed: ${dep.failureReason}`,
    'Rolled Back': 'Rollback recorded (no real infrastructure was changed).',
  };
  dep.events.push({ type: status.toLowerCase().replace(' ', '_'), message: note || messages[status], at: now });
  await dep.save();

  if (status === 'Rolled Back') {
    // Tell any active incident linked to this deployment on its timeline.
    const linked = await Incident.find({ deployment: dep._id, isActive: true });
    await Promise.all(linked.map((i) => timeline.addEvent(i._id, 'deployment_rolled_back', `Deployment v${dep.version} was rolled back.`, null)));
  }
  return dep;
}

const rollback = (id) => setStatus(id, 'Rolled Back');

// User-clicked action on a failed deployment: open (or find) a linked incident.
async function createIncidentFromDeployment(id, user) {
  const dep = await findOrFail(id);
  if (!['Failed', 'Rolled Back'].includes(dep.status)) {
    throw new AppError(400, 'Only failed deployments can have an incident created');
  }
  const service = await Service.findById(dep.service);
  return incidents.createIncident(
    {
      title: `Deployment failed: ${service.name} v${dep.version}`,
      description: dep.failureReason || 'Deployment failed.',
      service: dep.service,
      severity: 'SEV-2',
      source: 'deployment',
      conditionKey: 'DEPLOY_FAILURE',
      deployment: dep._id,
    },
    user
  );
}

function buildFilter(query) {
  const filter = {};
  if (query.service) filter.service = query.service;
  if (query.environment) filter.environment = query.environment;
  if (query.status) filter.status = query.status;
  if (query.search) filter.version = new RegExp(escapeRegex(query.search), 'i');
  return filter;
}

module.exports = { create, setStatus, rollback, createIncidentFromDeployment, buildFilter };
