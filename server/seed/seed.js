/*
 * Demo data seeder:  npm run seed   (from the repo root or the server folder)
 *
 * - Every document it creates has isDemo: true, so it is easy to tell apart from real records.
 * - Running it again first deletes the previous demo data, then recreates it.
 * - Passwords are NEVER hardcoded: set SEED_PASSWORD in server/.env, or a random one is generated
 *   and printed once at the end.
 * - Refuses to run when NODE_ENV=production unless ALLOW_SEED_IN_PRODUCTION=true.
 */
const crypto = require('crypto');
const mongoose = require('mongoose');
const env = require('../config/env');
const connectDB = require('../config/db');
const User = require('../models/User');
const Service = require('../models/Service');
const Incident = require('../models/Incident');
const IncidentEvent = require('../models/IncidentEvent');
const Deployment = require('../models/Deployment');
const Runbook = require('../models/Runbook');
const HealthSnapshot = require('../models/HealthSnapshot');
const Maintenance = require('../models/Maintenance');

const MIN = 60000;
const HOUR = 3600000;
const DAY = 86400000;
const now = Date.now();
const ago = (ms) => new Date(now - ms);

async function clearDemoData() {
  const demoServices = await Service.find({ isDemo: true }).select('_id');
  const demoIncidents = await Incident.find({ isDemo: true }).select('_id');
  await IncidentEvent.deleteMany({ incident: { $in: demoIncidents.map((i) => i._id) } });
  await HealthSnapshot.deleteMany({ service: { $in: demoServices.map((s) => s._id) } });
  await Promise.all([Incident, Deployment, Runbook, Maintenance, Service, User].map((M) => M.deleteMany({ isDemo: true })));
}

async function seed() {
  if (env.nodeEnv === 'production' && process.env.ALLOW_SEED_IN_PRODUCTION !== 'true') {
    throw new Error('Refusing to seed in production. Set ALLOW_SEED_IN_PRODUCTION=true if you really mean it.');
  }
  await connectDB(env.mongoUri);
  await clearDemoData();

  const generated = !process.env.SEED_PASSWORD;
  const password = process.env.SEED_PASSWORD || `${crypto.randomBytes(6).toString('hex')}A1`;
  const adminEmail = process.env.SEED_ADMIN_EMAIL || 'admin@opspilot.demo';

  // ---------- Users ----------
  const mk = (name, email, role) => User.create({ name, email, password, role, isDemo: true });
  const admin = await mk('Aarav Mehta', adminEmail, 'admin');
  const eng1 = await mk('Priya Nair', 'priya@opspilot.demo', 'engineer');
  const eng2 = await mk('Rohan Iyer', 'rohan@opspilot.demo', 'engineer');
  const eng3 = await mk('Sara Khan', 'sara@opspilot.demo', 'engineer');
  const viewer = await mk('Vikram Rao', 'viewer@opspilot.demo', 'viewer');

  // ---------- Services ----------
  const svcDefs = [
    { name: 'API Gateway', description: 'Public entry point that routes and rate-limits all API traffic.', owner: 'Platform Team', url: 'https://api.example.com', env: 'Production', baseline: { cpu: 40, memory: 55, responseTime: 110 }, status: 'Degraded', metrics: [62, 58, 1850], scenario: 'slow-response', maint: [eng1] },
    { name: 'Authentication Service', description: 'Handles login, tokens and sessions.', owner: 'Identity Team', url: 'https://auth.example.com', env: 'Production', baseline: { cpu: 30, memory: 45, responseTime: 90 }, status: 'Operational', metrics: [31, 47, 95], scenario: null, maint: [eng1] },
    { name: 'Payment Service', description: 'Processes payments and refunds.', owner: 'Payments Team', url: 'https://pay.example.com', env: 'Production', baseline: { cpu: 35, memory: 50, responseTime: 160 }, status: 'Down', metrics: [0, 0, 0], scenario: 'down', maint: [eng1, eng2] },
    { name: 'Database', description: 'Primary MongoDB cluster for application data.', owner: 'Data Team', url: 'mongodb://db.internal:27017', env: 'Production', baseline: { cpu: 45, memory: 65, responseTime: 25 }, status: 'Degraded', metrics: [92, 71, 210], scenario: 'high-cpu', maint: [eng2] },
    { name: 'Notification Service', description: 'Sends email, SMS and push notifications.', owner: 'Growth Team', url: 'https://notify.staging.example.com', env: 'Staging', baseline: { cpu: 22, memory: 40, responseTime: 140 }, status: 'Operational', metrics: [22, 40, 140], scenario: null, maint: [eng3] },
    { name: 'File Storage Service', description: 'Object storage for user uploads.', owner: 'Platform Team', url: 'https://files.example.com', env: 'Production', baseline: { cpu: 18, memory: 35, responseTime: 180 }, status: 'Maintenance', metrics: [12, 35, 180], scenario: null, maint: [eng3] },
  ];
  const S = {};
  for (const d of svcDefs) {
    S[d.name] = await Service.create({
      name: d.name,
      description: d.description,
      owner: d.owner,
      serviceUrl: d.url.startsWith('http') ? d.url : '',
      environment: d.env,
      healthStatus: d.status,
      cpuUsage: d.metrics[0],
      memoryUsage: d.metrics[1],
      responseTime: d.metrics[2],
      lastHealthCheck: new Date(),
      baseline: d.baseline,
      simulation: { scenario: d.scenario },
      maintainers: d.maint.map((u) => u._id),
      isDemo: true,
    });
  }

  // ---------- Runbooks ----------
  const rb = (title, category, severity, service, description, steps) =>
    Runbook.create({
      title, category, severity, description,
      service: service ? service._id : null,
      steps: steps.map(([t, i], idx) => ({ order: idx + 1, title: t, instruction: i })),
      createdBy: admin._id,
      isDemo: true,
    });
  const rbCpu = await rb('High CPU Utilization', 'Performance', 'SEV-3', S['Database'], 'Steps to find and reduce sustained high CPU.', [
    ['Confirm the spike', 'Check the CPU graph for the last hour. Is it sustained or a short burst?'],
    ['Find expensive queries', 'List the slowest running operations and note any full collection scans.'],
    ['Check recent deployments', 'Compare the spike start time against the deployment history.'],
    ['Mitigate', 'Add a missing index, kill runaway queries, or scale the instance up.'],
    ['Verify recovery', 'Confirm CPU stays below 70% for 15 minutes.'],
  ]);
  const rbDb = await rb('Database Connection Failure', 'Database', 'SEV-2', S['Database'], 'Applications cannot connect to the database.', [
    ['Check cluster status', 'Is the primary reachable? Check the cluster dashboard.'],
    ['Check connection limits', 'Compare current connections with the configured maximum.'],
    ['Check network and credentials', 'Verify IP allow-list entries and that credentials have not been rotated.'],
    ['Restart connection pools', 'Restart application pods one at a time.'],
  ]);
  const rbGw = await rb('API Gateway Timeout', 'Networking', 'SEV-3', S['API Gateway'], 'Clients see 504 or very slow responses from the gateway.', [
    ['Identify the slow upstream', 'Check per-route latency to see which backend is slow.'],
    ['Check gateway resources', 'Review CPU, memory and open connections on the gateway.'],
    ['Review timeout settings', 'Confirm upstream timeouts are shorter than the client timeout.'],
    ['Shed load', 'Enable rate limiting for heavy clients if needed.'],
  ]);
  const rbPay = await rb('Payment Service Unavailable', 'Availability', 'SEV-1', S['Payment Service'], 'Payments are failing or the service is unreachable.', [
    ['Declare the incident', 'Post in the incident channel and notify the on-call manager.'],
    ['Check health endpoint', 'Call the health URL and note the response.'],
    ['Check the payment provider', 'Look at the provider status page for outages.'],
    ['Roll back last deployment', 'If a deployment happened in the last hour, record a rollback.'],
    ['Confirm payments succeed', 'Run a test transaction in staging, then production.'],
  ]);
  await rb('Memory Utilization Critical', 'Capacity', 'SEV-3', null, 'Memory usage is close to the limit.', [
    ['Check for a leak', 'Does memory grow steadily without dropping after load falls?'],
    ['Capture a heap snapshot', 'Take a snapshot before restarting so the cause can be analysed.'],
    ['Restart the instance', 'Restart one instance at a time to avoid downtime.'],
    ['Raise limits or scale out', 'Increase memory limits or add instances if load is genuinely higher.'],
  ]);

  // ---------- Deployments ----------
  const dep = (svc, version, status, branch, hash, by, startedAgo, durMin, notes, extra = {}) => {
    const startedAt = ago(startedAgo);
    const completedAt = status === 'Pending' || status === 'Running' ? null : new Date(startedAt.getTime() + durMin * MIN);
    const events = [
      { type: 'created', message: `Deployment of ${svc.name} v${version} created (simulated).`, at: new Date(startedAt.getTime() - MIN) },
      { type: 'running', message: 'Deployment started.', at: startedAt },
    ];
    if (status === 'Successful') events.push({ type: 'successful', message: 'Deployment completed successfully.', at: completedAt });
    if (status === 'Failed' || extra.rolledBackAt) events.push({ type: 'failed', message: `Deployment failed: ${extra.failureReason}`, at: completedAt });
    if (extra.rolledBackAt) events.push({ type: 'rolled_back', message: 'Rollback recorded (no real infrastructure was changed).', at: extra.rolledBackAt });
    return Deployment.create({
      service: svc._id, version, environment: svc.environment, status, branch, commitHash: hash, triggeredBy: by._id,
      notes, startedAt, completedAt, events, createdAt: new Date(startedAt.getTime() - MIN), isDemo: true, ...extra,
    });
  };
  const dPay1 = await dep(S['Payment Service'], '2.0.3', 'Rolled Back', 'release/2.0', 'a41c9e2', eng1, 6 * DAY, 4, 'Adds retry logic for card payments.', {
    failureReason: 'Error rate exceeded 5% after release.', rolledBackAt: new Date(now - 6 * DAY + 40 * MIN),
  });
  await dep(S['Payment Service'], '2.1.0', 'Successful', 'main', 'b7d03f1', eng1, 5 * DAY, 5, 'Fixes retry bug from 2.0.3.');
  await dep(S['API Gateway'], '3.4.1', 'Successful', 'main', 'c92e5a8', eng2, 3 * DAY, 3, 'Updates routing table.');
  await dep(S['Authentication Service'], '1.9.0', 'Successful', 'main', 'd15f7b4', eng1, 4 * DAY, 6, 'Token refresh improvements.');
  await dep(S['Database'], '5.2.0', 'Failed', 'release/5.2', 'e80a2c6', eng2, 1 * DAY, 7, 'Index migration for orders collection.', {
    failureReason: 'Migration timed out on the primary.',
  });
  await dep(S['Notification Service'], '0.8.2', 'Successful', 'develop', 'f33b9d0', eng3, 2 * DAY, 2, 'New email template engine.');

  // ---------- Incidents + timeline ----------
  // events: [minutesAfterCreation, eventType, description, user|null]
  async function incident(def, events) {
    const createdAt = ago(def.createdAgo);
    const resolvedAt = def.resolvedAfterMin ? new Date(createdAt.getTime() + def.resolvedAfterMin * MIN) : null;
    const inc = await Incident.create({
      title: def.title, description: def.description, service: def.service._id, severity: def.severity, status: def.status,
      assignedTo: def.assignedTo ? def.assignedTo._id : null, source: def.source || 'manual', conditionKey: def.conditionKey,
      rootCause: def.rootCause || '', resolutionNotes: def.resolutionNotes || '', deployment: def.deployment || null,
      runbooks: def.runbooks || [], createdAt, resolvedAt, isDemo: true,
    });
    await IncidentEvent.insertMany(
      events.map(([min, eventType, description, user]) => ({
        incident: inc._id, eventType, description, performedBy: user ? user._id : null,
        createdAt: new Date(createdAt.getTime() + min * MIN),
      }))
    );
    return inc;
  }

  const payStep = (n) => rbPay.steps[n]._id;
  const cpuStep = (n) => rbCpu.steps[n]._id;

  await incident(
    { title: 'Payment Service is down', description: 'Service is not responding to health checks. (simulated)', service: S['Payment Service'], severity: 'SEV-1', status: 'Investigating', assignedTo: eng1, source: 'simulation', conditionKey: 'DOWN', createdAgo: 2 * HOUR,
      runbooks: [{ runbook: rbPay._id, completedSteps: [{ stepId: payStep(0), completedBy: eng1._id }, { stepId: payStep(1), completedBy: eng1._id }] }] },
    [
      [0, 'incident_created', 'Incident created (SEV-1, source: simulation).', null],
      [5, 'engineer_assigned', 'Assigned to Priya Nair.', admin],
      [8, 'investigation_started', 'Investigation started.', eng1],
      [12, 'runbook_attached', 'Runbook attached: Payment Service Unavailable.', eng1],
      [15, 'runbook_step_completed', 'Completed step 1: Declare the incident', eng1],
      [22, 'runbook_step_completed', 'Completed step 2: Check health endpoint', eng1],
      [30, 'investigation_note', 'Health endpoint returns connection refused. Checking the payment provider next.', eng1],
    ]
  );
  await incident(
    { title: 'High CPU utilization on Database', description: 'CPU usage crossed the configured threshold. (simulated)', service: S['Database'], severity: 'SEV-2', status: 'Identified', assignedTo: eng2, source: 'simulation', conditionKey: 'HIGH_CPU', createdAgo: 5 * HOUR,
      rootCause: 'Unindexed query on the orders collection.',
      runbooks: [{ runbook: rbCpu._id, completedSteps: [{ stepId: cpuStep(0), completedBy: eng2._id }] }] },
    [
      [0, 'incident_created', 'Incident created (SEV-2, source: simulation).', null],
      [10, 'engineer_assigned', 'Assigned to Rohan Iyer.', admin],
      [14, 'investigation_started', 'Investigation started.', eng2],
      [20, 'runbook_attached', 'Runbook attached: High CPU Utilization.', eng2],
      [25, 'runbook_step_completed', 'Completed step 1: Confirm the spike', eng2],
      [60, 'investigation_note', 'Slow query log shows a full scan on orders. Failed 5.2.0 migration may be related.', eng2],
      [75, 'status_changed', 'Status changed from Investigating to Identified.', eng2],
    ]
  );
  await incident(
    { title: 'Slow response times on API Gateway', description: 'Response time crossed the configured threshold. (simulated)', service: S['API Gateway'], severity: 'SEV-3', status: 'Open', source: 'simulation', conditionKey: 'SLOW_RESPONSE', createdAgo: 40 * MIN },
    [[0, 'incident_created', 'Incident created (SEV-3, source: simulation).', null]]
  );
  await incident(
    { title: 'Notification queue backlog', description: 'Emails are being delivered with a delay of about 10 minutes.', service: S['Notification Service'], severity: 'SEV-4', status: 'Monitoring', assignedTo: eng3, createdAgo: 1 * DAY },
    [
      [0, 'incident_created', 'Incident created (SEV-4, source: manual).', eng3],
      [10, 'engineer_assigned', 'Assigned to Sara Khan.', eng3],
      [20, 'investigation_started', 'Investigation started.', eng3],
      [90, 'status_changed', 'Status changed from Investigating to Monitoring.', eng3],
    ]
  );
  await incident(
    { title: 'Elevated login latency on Authentication Service', description: 'Users report slow logins.', service: S['Authentication Service'], severity: 'SEV-2', status: 'Resolved', assignedTo: eng1, source: 'simulation', createdAgo: 3 * DAY, resolvedAfterMin: 95,
      rootCause: 'Connection pool exhausted after a traffic spike.', resolutionNotes: 'Raised pool size and restarted pods.' },
    [
      [0, 'incident_created', 'Incident created (SEV-2, source: simulation).', null],
      [4, 'engineer_assigned', 'Assigned to Priya Nair.', admin],
      [8, 'investigation_started', 'Investigation started.', eng1],
      [50, 'service_recovered', 'Service health returned to Operational (simulated).', null],
      [95, 'incident_resolved', 'Incident resolved. Raised pool size and restarted pods.', eng1],
    ]
  );
  await incident(
    { title: 'Deployment failed: Payment Service v2.0.3', description: 'Error rate exceeded 5% after release.', service: S['Payment Service'], severity: 'SEV-2', status: 'Resolved', assignedTo: eng1, source: 'deployment', deployment: dPay1._id, createdAgo: 6 * DAY, resolvedAfterMin: 180,
      rootCause: 'Retry logic caused duplicate charges attempts.', resolutionNotes: 'Rolled back to 2.0.2; fix shipped in 2.1.0.' },
    [
      [0, 'incident_created', 'Incident created (SEV-2, source: deployment).', eng1],
      [0, 'deployment_linked', 'Incident linked to a deployment.', eng1],
      [10, 'investigation_started', 'Investigation started.', eng1],
      [40, 'deployment_rolled_back', 'Deployment v2.0.3 was rolled back.', null],
      [180, 'incident_resolved', 'Incident resolved. Rolled back to 2.0.2; fix shipped in 2.1.0.', eng1],
    ]
  );
  await incident(
    { title: 'Old notification templates sending', description: 'Some users received outdated templates.', service: S['Notification Service'], severity: 'SEV-4', status: 'Closed', assignedTo: eng3, createdAgo: 10 * DAY, resolvedAfterMin: 240,
      rootCause: 'Template cache was not invalidated.', resolutionNotes: 'Cleared cache and added invalidation on publish.' },
    [
      [0, 'incident_created', 'Incident created (SEV-4, source: manual).', eng3],
      [240, 'incident_resolved', 'Incident resolved. Cleared cache and added invalidation on publish.', eng3],
      [300, 'status_changed', 'Status changed from Resolved to Closed.', eng3],
    ]
  );
  await incident(
    { title: 'Memory utilization critical on File Storage Service', description: 'Memory usage crossed the threshold.', service: S['File Storage Service'], severity: 'SEV-3', status: 'Resolved', assignedTo: eng3, source: 'simulation', createdAgo: 14 * DAY, resolvedAfterMin: 120,
      rootCause: 'Memory leak in the thumbnail worker.', resolutionNotes: 'Restarted workers, patch scheduled.' },
    [
      [0, 'incident_created', 'Incident created (SEV-3, source: simulation).', null],
      [20, 'investigation_started', 'Investigation started.', eng3],
      [120, 'incident_resolved', 'Incident resolved. Restarted workers, patch scheduled.', eng3],
    ]
  );
  await incident(
    { title: 'API Gateway timeouts', description: 'Clients receiving 504 responses.', service: S['API Gateway'], severity: 'SEV-2', status: 'Resolved', assignedTo: eng2, createdAgo: 21 * DAY, resolvedAfterMin: 75,
      rootCause: 'Upstream timeout longer than gateway timeout.', resolutionNotes: 'Aligned timeouts across services.' },
    [
      [0, 'incident_created', 'Incident created (SEV-2, source: manual).', eng2],
      [75, 'incident_resolved', 'Incident resolved. Aligned timeouts across services.', eng2],
    ]
  );
  await incident(
    { title: 'Database connection failures', description: 'Applications unable to connect to the primary.', service: S['Database'], severity: 'SEV-1', status: 'Resolved', assignedTo: eng2, createdAgo: 35 * DAY, resolvedAfterMin: 55,
      rootCause: 'Connection limit reached.', resolutionNotes: 'Increased connection limit and fixed a leaking client.' },
    [
      [0, 'incident_created', 'Incident created (SEV-1, source: manual).', admin],
      [55, 'incident_resolved', 'Incident resolved. Increased connection limit and fixed a leaking client.', eng2],
    ]
  );

  // ---------- Simulated health history (14 days, hourly) so availability and trends have data ----------
  // outages: [service, hoursAgoStart, hoursAgoEnd, status]
  const outages = [
    ['Payment Service', 2, 0, 'Down'],
    ['Payment Service', 144, 143, 'Down'],
    ['Authentication Service', 72, 71, 'Down'],
    ['Database', 5, 0, 'Degraded'],
    ['API Gateway', 1, 0, 'Degraded'],
    ['File Storage Service', 24, 0, 'Maintenance'],
  ];
  const snaps = [];
  for (const d of svcDefs) {
    const svc = S[d.name];
    for (let h = 14 * 24; h >= 0; h -= 1) {
      const hit = outages.find(([n, from, to]) => n === d.name && h <= from && h > to - (to === 0 ? 1 : 0));
      const status = hit ? hit[3] : 'Operational';
      const wobble = Math.sin(h / 3) * 0.1 + 1;
      snaps.push({
        service: svc._id, healthStatus: status,
        responseTime: status === 'Down' ? 0 : Math.round(d.baseline.responseTime * wobble * (status === 'Degraded' ? 8 : 1)),
        cpuUsage: status === 'Down' ? 0 : Math.round(d.baseline.cpu * wobble),
        memoryUsage: status === 'Down' ? 0 : Math.round(d.baseline.memory * wobble),
        recordedAt: ago(h * HOUR),
      });
    }
  }
  await HealthSnapshot.insertMany(snaps);

  // ---------- Maintenance announcement ----------
  await Maintenance.create({
    title: 'File storage index rebuild', description: 'File Storage Service will be read-only during the rebuild.',
    services: [S['File Storage Service']._id], startsAt: ago(24 * HOUR), endsAt: new Date(now + 6 * HOUR), createdBy: admin._id, isDemo: true,
  });

  console.log('\nDemo data created (all records flagged isDemo: true).');
  console.log('Demo logins (shared password):');
  [admin, eng1, eng2, eng3, viewer].forEach((u) => console.log(`  ${u.role.padEnd(9)} ${u.email}`));
  console.log(generated ? `\nGenerated password (shown once): ${password}` : '\nPassword: the value of SEED_PASSWORD');
}

seed()
  .catch((err) => {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
