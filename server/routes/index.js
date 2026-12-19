const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const v = require('../validators');

const auth = require('../controllers/authController');
const users = require('../controllers/userController');
const dashboard = require('../controllers/dashboardController');
const services = require('../controllers/serviceController');
const incidents = require('../controllers/incidentController');
const deployments = require('../controllers/deploymentController');
const runbooks = require('../controllers/runbookController');
const simulation = require('../controllers/simulationController');
const pub = require('../controllers/publicController');

const router = express.Router();
const ADMIN = 'admin';
const ENG = 'engineer';
const VIEW = 'viewer';
// Pattern on every protected route:  authenticate -> authorize(roles) -> validators -> validate -> controller
const guard = (...roles) => [authenticate, authorize(...roles)];
const ALL = [ADMIN, ENG, VIEW];
const WRITERS = [ADMIN, ENG];

// ---------- Auth ----------
router.post('/auth/register', v.register, validate, auth.register);
router.post('/auth/login', v.login, validate, auth.login);
router.post('/auth/logout', authenticate, auth.logout);
router.get('/auth/me', authenticate, auth.me);
router.put('/auth/me', authenticate, v.updateProfile, validate, auth.updateMe);

// ---------- Users (Team page) ----------
router.get('/users', guard(ADMIN, ENG), users.list);
router.patch('/users/:id/role', guard(ADMIN), v.setRole, validate, users.setRole);

// ---------- Dashboard ----------
router.get('/dashboard/overview', guard(...ALL), dashboard.overview);
router.get('/dashboard/service-health', guard(...ALL), dashboard.serviceHealth);
router.get('/dashboard/recent-incidents', guard(...ALL), dashboard.recentIncidents);
router.get('/dashboard/deployment-summary', guard(...ALL), dashboard.deploymentSummary);
router.get('/dashboard/response-trend', guard(...ALL), dashboard.responseTrend);

// ---------- Services ----------
router.get('/services', guard(...ALL), v.listServices, validate, services.list);
router.post('/services', guard(...WRITERS), v.createService, validate, services.create);
router.get('/services/:id', guard(...ALL), v.id, validate, services.get);
router.put('/services/:id', guard(...WRITERS), v.updateService, validate, services.update);
router.delete('/services/:id', guard(ADMIN), v.id, validate, services.remove);
router.patch('/services/:id/health', guard(...WRITERS), v.setHealth, validate, services.setHealth);

// ---------- Incidents ----------
router.get('/incidents', guard(...ALL), v.listIncidents, validate, incidents.list);
router.post('/incidents', guard(...WRITERS), v.createIncident, validate, incidents.create);
router.get('/incidents/:id', guard(...ALL), v.id, validate, incidents.get);
router.put('/incidents/:id', guard(...WRITERS), v.updateIncident, validate, incidents.update);
router.patch('/incidents/:id/status', guard(...WRITERS), v.incidentStatus, validate, incidents.setStatus);
router.patch('/incidents/:id/assign', guard(...WRITERS), v.assignIncident, validate, incidents.assign);
router.post('/incidents/:id/events', guard(...WRITERS), v.addEvent, validate, incidents.addEvent);
router.post('/incidents/:id/runbooks', guard(...WRITERS), v.attachRunbook, validate, incidents.attachRunbook);
router.patch('/incidents/:id/runbooks/:runbookId/steps/:stepId', guard(...WRITERS), v.toggleStep, validate, incidents.toggleStep);

// ---------- Deployments ----------
router.get('/deployments', guard(...ALL), v.listDeployments, validate, deployments.list);
router.post('/deployments', guard(...WRITERS), v.createDeployment, validate, deployments.create);
router.get('/deployments/:id', guard(...ALL), v.id, validate, deployments.get);
router.patch('/deployments/:id/status', guard(...WRITERS), v.deploymentStatus, validate, deployments.setStatus);
router.post('/deployments/:id/rollback', guard(...WRITERS), v.id, validate, deployments.rollback);
router.post('/deployments/:id/incident', guard(...WRITERS), v.id, validate, deployments.createIncident);

// ---------- Runbooks ----------
router.get('/runbooks', guard(...ALL), v.paging, validate, runbooks.list);
router.post('/runbooks', guard(...WRITERS), v.createRunbook, validate, runbooks.create);
router.get('/runbooks/:id', guard(...ALL), v.id, validate, runbooks.get);
router.put('/runbooks/:id', guard(...WRITERS), v.updateRunbook, validate, runbooks.update);
router.delete('/runbooks/:id', guard(...WRITERS), v.id, validate, runbooks.remove);

// ---------- Analytics ----------
router.get('/analytics/overview', guard(...ALL), dashboard.analyticsOverview);
router.get('/analytics/incidents', guard(...ALL), dashboard.analyticsIncidents);
router.get('/analytics/deployments', guard(...ALL), dashboard.analyticsDeployments);
router.get('/analytics/availability', guard(...ALL), dashboard.analyticsAvailability);

// ---------- Simulation ----------
router.post('/simulation/failure', guard(ADMIN), v.simFailure, validate, simulation.failure);
router.post('/simulation/recovery', guard(ADMIN), v.simRecovery, validate, simulation.recovery);
router.post('/simulation/tick', guard(ADMIN), simulation.tick);
router.post('/simulation/deployment', guard(...WRITERS), v.simDeployment, validate, simulation.deployment);
router.get('/simulation/status', guard(...WRITERS), simulation.status);

// ---------- Maintenance announcements (admin) ----------
router.get('/maintenance', guard(ADMIN), pub.listMaintenance);
router.post('/maintenance', guard(ADMIN), v.createMaintenance, validate, pub.createMaintenance);
router.delete('/maintenance/:id', guard(ADMIN), v.id, validate, pub.removeMaintenance);

// ---------- Public (NO authentication) ----------
router.get('/public/status', pub.status);
router.get('/public/incidents', pub.incidents);

module.exports = router;
