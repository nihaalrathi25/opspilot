const { body, param, query } = require('express-validator');
const C = require('../utils/constants');

const id = (name = 'id') => param(name).isMongoId().withMessage(`Invalid ${name}`);
const optionalMongoId = (field) => body(field).optional({ nullable: true, checkFalsy: true }).isMongoId().withMessage(`Invalid ${field}`);

const password = body('password')
  .isLength({ min: 8 }).withMessage('Password must be at least 8 characters')
  .matches(/[A-Za-z]/).withMessage('Password must contain a letter')
  .matches(/\d/).withMessage('Password must contain a number');

const paging = [
  query('page').optional().isInt({ min: 1 }).withMessage('page must be a positive integer'),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit must be 1-100'),
];

exports.id = [id()];
exports.paging = paging;

exports.register = [
  body('name').trim().notEmpty().withMessage('Name is required'),
  body('email').trim().isEmail().withMessage('A valid email is required').normalizeEmail(),
  password,
];
exports.login = [
  body('email').trim().isEmail().withMessage('A valid email is required').normalizeEmail(),
  body('password').notEmpty().withMessage('Password is required'),
];
exports.updateProfile = [
  body('name').optional().trim().notEmpty().withMessage('Name cannot be empty'),
  body('password').optional().isLength({ min: 8 }).withMessage('Password must be at least 8 characters')
    .matches(/[A-Za-z]/).withMessage('Password must contain a letter').matches(/\d/).withMessage('Password must contain a number'),
];
exports.setRole = [id(), body('role').isIn(C.ROLES).withMessage(`role must be one of: ${C.ROLES.join(', ')}`)];

exports.createService = [
  body('name').trim().notEmpty().withMessage('Service name is required'),
  body('environment').optional().isIn(C.ENVIRONMENTS).withMessage(`environment must be one of: ${C.ENVIRONMENTS.join(', ')}`),
  body('serviceUrl').optional({ checkFalsy: true }).isURL({ require_tld: false }).withMessage('serviceUrl must be a valid URL'),
  body('healthCheckInterval').optional().isInt({ min: 5 }).withMessage('healthCheckInterval must be at least 5 seconds'),
  body('isPublic').optional().isBoolean().withMessage('isPublic must be true or false'),
];
exports.updateService = [
  id(),
  body('name').optional().trim().notEmpty().withMessage('Service name cannot be empty'),
  body('environment').optional().isIn(C.ENVIRONMENTS).withMessage(`environment must be one of: ${C.ENVIRONMENTS.join(', ')}`),
  body('serviceUrl').optional({ checkFalsy: true }).isURL({ require_tld: false }).withMessage('serviceUrl must be a valid URL'),
  body('healthCheckInterval').optional().isInt({ min: 5 }).withMessage('healthCheckInterval must be at least 5 seconds'),
  body('isPublic').optional().isBoolean().withMessage('isPublic must be true or false'),
];
exports.setHealth = [id(), body('healthStatus').isIn(C.HEALTH_STATUSES).withMessage(`healthStatus must be one of: ${C.HEALTH_STATUSES.join(', ')}`)];
exports.listServices = [...paging, query('environment').optional().isIn(C.ENVIRONMENTS).withMessage('Invalid environment')];

exports.createIncident = [
  body('title').trim().notEmpty().withMessage('Title is required'),
  body('service').isMongoId().withMessage('A valid service is required'),
  body('severity').optional().isIn(C.SEVERITIES).withMessage(`severity must be one of: ${C.SEVERITIES.join(', ')}`),
  optionalMongoId('deployment'),
];
exports.updateIncident = [
  id(),
  body('title').optional().trim().notEmpty().withMessage('Title cannot be empty'),
  body('severity').optional().isIn(C.SEVERITIES).withMessage(`severity must be one of: ${C.SEVERITIES.join(', ')}`),
];
exports.incidentStatus = [id(), body('status').isIn(C.INCIDENT_STATUSES).withMessage(`status must be one of: ${C.INCIDENT_STATUSES.join(', ')}`)];
exports.assignIncident = [id(), body('assignedTo').isMongoId().withMessage('A valid engineer id is required')];
exports.addEvent = [
  id(),
  body('eventType').isIn(C.MANUAL_EVENT_TYPES).withMessage(`eventType must be one of: ${C.MANUAL_EVENT_TYPES.join(', ')}`),
  body('description').trim().notEmpty().withMessage('Description is required'),
];
exports.attachRunbook = [id(), body('runbookId').isMongoId().withMessage('A valid runbook id is required')];
exports.toggleStep = [id(), param('runbookId').isMongoId(), param('stepId').isMongoId(), body('completed').isBoolean().withMessage('completed must be true or false')];
exports.listIncidents = [
  ...paging,
  query('status').optional().isIn(C.INCIDENT_STATUSES).withMessage('Invalid status'),
  query('severity').optional().isIn(C.SEVERITIES).withMessage('Invalid severity'),
];

exports.createDeployment = [
  body('service').isMongoId().withMessage('A valid service is required'),
  body('version').trim().notEmpty().withMessage('Version is required'),
  body('environment').optional().isIn(C.ENVIRONMENTS).withMessage('Invalid environment'),
];
exports.deploymentStatus = [id(), body('status').isIn(C.DEPLOYMENT_STATUSES).withMessage(`status must be one of: ${C.DEPLOYMENT_STATUSES.join(', ')}`)];
exports.listDeployments = [...paging, query('environment').optional().isIn(C.ENVIRONMENTS), query('status').optional().isIn(C.DEPLOYMENT_STATUSES)];

const runbookBody = [
  body('title').trim().notEmpty().withMessage('Title is required'),
  body('severity').optional().isIn(C.SEVERITIES).withMessage('Invalid severity'),
  optionalMongoId('service'),
  body('steps').optional().isArray().withMessage('steps must be an array'),
  body('steps.*.title').trim().notEmpty().withMessage('Each step needs a title'),
];
exports.createRunbook = runbookBody;
exports.updateRunbook = [id(), ...runbookBody];

exports.simFailure = [body('serviceId').isMongoId().withMessage('A valid serviceId is required'), body('scenario').optional().isIn(C.SCENARIOS).withMessage(`scenario must be one of: ${C.SCENARIOS.join(', ')}`)];
exports.simRecovery = [body('serviceId').isMongoId().withMessage('A valid serviceId is required')];
exports.simDeployment = [
  body('serviceId').isMongoId().withMessage('A valid serviceId is required'),
  body('version').trim().notEmpty().withMessage('Version is required'),
  body('outcome').optional().isIn(['success', 'failure', 'random']).withMessage('outcome must be success, failure or random'),
];

exports.createMaintenance = [
  body('title').trim().notEmpty().withMessage('Title is required'),
  body('startsAt').isISO8601().withMessage('startsAt must be a valid date'),
  body('endsAt').isISO8601().withMessage('endsAt must be a valid date'),
  body('services').optional().isArray(),
  body('services.*').optional().isMongoId(),
];
