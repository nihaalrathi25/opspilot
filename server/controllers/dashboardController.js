const dashboard = require('../services/dashboardService');
const analytics = require('../services/analyticsService');
const { asyncHandler, ok } = require('../utils/helpers');

exports.overview = asyncHandler(async (req, res) => ok(res, await dashboard.overview({ environment: req.query.environment })));
exports.serviceHealth = asyncHandler(async (req, res) => ok(res, await dashboard.serviceHealth({ environment: req.query.environment })));
exports.recentIncidents = asyncHandler(async (req, res) => ok(res, { incidents: await dashboard.recentIncidents(Number(req.query.limit) || 5) }));
exports.deploymentSummary = asyncHandler(async (req, res) => ok(res, await dashboard.deploymentSummary()));
exports.responseTrend = asyncHandler(async (req, res) => ok(res, await dashboard.responseTrend({ hours: Number(req.query.hours) || 24 })));

exports.analyticsOverview = asyncHandler(async (req, res) => ok(res, await analytics.overview()));
exports.analyticsIncidents = asyncHandler(async (req, res) => ok(res, await analytics.incidentStats()));
exports.analyticsDeployments = asyncHandler(async (req, res) => ok(res, await analytics.deploymentStats()));
exports.analyticsAvailability = asyncHandler(async (req, res) => ok(res, await analytics.availability({ days: Math.min(Number(req.query.days) || 7, 30) })));
