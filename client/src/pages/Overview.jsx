import { useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Activity, AlertTriangle, CheckCircle2, Clock, Rocket, Server, XCircle, Zap } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import PageHeader, { SimulatedTag } from '../components/ui/PageHeader';
import MetricCard from '../components/ui/MetricCard';
import ChartCard from '../components/ui/ChartCard';
import ServiceCard from '../components/domain/ServiceCard';
import IncidentTable from '../components/domain/IncidentTable';
import LoadingSkeleton from '../components/ui/LoadingSkeleton';
import ErrorState from '../components/ui/ErrorState';
import EmptyState from '../components/ui/EmptyState';
import useFetch from '../hooks/useFetch';
import { useAuth } from '../context/AuthContext';
import { useEnvironment } from '../context/EnvContext';
import { analyticsApi, dashboardApi, errorMessage, simulationApi } from '../services/api';
import { HEALTH_COLORS, SCENARIOS, formatDateTime } from '../utils/format';

const tooltipStyle = { background: '#151F32', border: '1px solid #273449', borderRadius: 8, fontSize: 12 };

export default function Overview() {
  const { environment } = useEnvironment();
  const { isAdmin } = useAuth();
  const [scenario, setScenario] = useState({ serviceId: '', type: 'down' });
  const [busy, setBusy] = useState(false);

  // Dashboard data refreshes by itself every 15 seconds (it reads what the backend simulation wrote to MongoDB).
  const opts = { pollMs: 15000 };
  const overview = useFetch(() => dashboardApi.overview({ environment: environment || undefined }), [environment], opts);
  const health = useFetch(() => dashboardApi.serviceHealth({ environment: environment || undefined }), [environment], opts);
  const recent = useFetch(() => dashboardApi.recentIncidents(), [], opts);
  const deployments = useFetch(() => dashboardApi.deploymentSummary(), [], opts);
  const trend = useFetch(() => dashboardApi.responseTrend(), [], opts);
  const incidentStats = useFetch(() => analyticsApi.incidents(), [], opts);

  const reloadAll = () => [overview, health, recent, deployments, trend, incidentStats].forEach((r) => r.reload());

  const trigger = async (kind) => {
    if (!scenario.serviceId) return toast.error('Choose a service first');
    setBusy(true);
    try {
      const res = kind === 'failure' ? await simulationApi.failure(scenario.serviceId, scenario.type) : await simulationApi.recovery(scenario.serviceId);
      toast.success(res.message);
      reloadAll();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (overview.error) return <ErrorState message={overview.error} onRetry={reloadAll} />;
  const o = overview.data?.data;
  const services = health.data?.data?.services || [];
  const dep = deployments.data?.data;
  const distribution = o ? ['Operational', 'Degraded', 'Down', 'Maintenance'].map((n) => ({ name: n, value: o[n.toLowerCase()] })).filter((x) => x.value > 0) : [];
  const trendPoints = (trend.data?.data?.points || []).map((p) => ({ ...p, label: formatDateTime(p.time) }));
  const depBars = dep ? ['Successful', 'Failed', 'Rolled Back'].map((n) => ({ name: n, count: dep.counts[n] })) : [];
  const depColors = { Successful: '#10B981', Failed: '#EF4444', 'Rolled Back': '#F59E0B' };

  return (
    <div>
      <PageHeader
        title="Overview"
        subtitle={environment ? `Showing ${environment} services` : 'All environments'}
        actions={<SimulatedTag />}
      />

      {overview.loading && !o ? (
        <LoadingSkeleton rows={4} cards />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
            <MetricCard label="Services" value={o.totalServices} icon={Server} />
            <MetricCard label="Operational" value={o.operational} icon={CheckCircle2} tone="success" />
            <MetricCard label="Degraded" value={o.degraded} icon={AlertTriangle} tone={o.degraded ? 'warning' : 'default'} />
            <MetricCard label="Down" value={o.down} icon={XCircle} tone={o.down ? 'danger' : 'default'} />
            <MetricCard label="Active incidents" value={o.activeIncidents} icon={Activity} tone={o.activeIncidents ? 'danger' : 'default'} />
            <MetricCard label="Successful deploys" value={o.successfulDeployments} icon={Rocket} />
            <MetricCard label="Avg response" value={o.averageResponseTime === null ? 'No data' : `${o.averageResponseTime} ms`} icon={Clock} hint="Services that are up" />
          </div>

          {isAdmin && (
            <div className="card mt-4 flex flex-wrap items-end gap-3 p-4">
              <div className="mr-auto">
                <h3 className="flex items-center gap-2 text-sm font-semibold"><Zap size={15} className="text-warning" /> Simulation controls <SimulatedTag /></h3>
                <p className="text-xs text-muted">Admin only. Starts or ends a simulated failure; the backend then creates the incident.</p>
              </div>
              <select className="input w-auto" value={scenario.serviceId} onChange={(e) => setScenario({ ...scenario, serviceId: e.target.value })} aria-label="Service">
                <option value="">Select service...</option>
                {services.map((s) => <option key={s._id} value={s._id}>{s.name} ({s.environment})</option>)}
              </select>
              <select className="input w-auto" value={scenario.type} onChange={(e) => setScenario({ ...scenario, type: e.target.value })} aria-label="Failure type">
                {SCENARIOS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
              <button className="btn-danger" disabled={busy} onClick={() => trigger('failure')}>Trigger failure</button>
              <button className="btn-secondary" disabled={busy} onClick={() => trigger('recovery')}>Recover</button>
            </div>
          )}

          <section className="mt-6 grid gap-4 lg:grid-cols-3">
            <ChartCard title="Service health distribution" subtitle="Simulated" empty={!distribution.length}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={distribution} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80} paddingAngle={2} label={({ name, value }) => `${name} ${value}`} labelLine={false} fontSize={11}>
                    {distribution.map((d) => <Cell key={d.name} fill={HEALTH_COLORS[d.name]} stroke="none" />)}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                </PieChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard title="Average response time (24h)" subtitle="Simulated, hourly average of services that are up" empty={!trendPoints.length} emptyText="No health history yet">
              <ResponsiveContainer>
                <LineChart data={trendPoints}>
                  <CartesianGrid stroke="#273449" strokeDasharray="3 3" />
                  <XAxis dataKey="label" stroke="#94A3B8" fontSize={10} minTickGap={30} />
                  <YAxis stroke="#94A3B8" fontSize={10} unit=" ms" width={55} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Line type="monotone" dataKey="avgResponseTime" name="Avg response (ms)" stroke="#6366F1" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard title="Incident frequency" subtitle="Incidents created per month" empty={!incidentStats.data?.data?.totalIncidents} emptyText="No incidents yet">
              <ResponsiveContainer>
                <BarChart data={incidentStats.data?.data?.byMonth || []}>
                  <CartesianGrid stroke="#273449" strokeDasharray="3 3" />
                  <XAxis dataKey="month" stroke="#94A3B8" fontSize={10} />
                  <YAxis stroke="#94A3B8" fontSize={10} allowDecimals={false} width={30} />
                  <Tooltip contentStyle={tooltipStyle} cursor={{ fill: '#ffffff10' }} />
                  <Bar dataKey="count" name="Incidents" fill="#6366F1" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </section>

          <section className="mt-4 grid gap-4 lg:grid-cols-3">
            <ChartCard
              title="Deployment success rate"
              subtitle={dep?.successRate === null || dep?.successRate === undefined ? 'No completed deployments yet' : `${dep.successRate}% of completed deployments succeeded`}
              empty={!depBars.some((d) => d.count)}
              emptyText="No completed deployments yet"
            >
              <ResponsiveContainer>
                <BarChart data={depBars}>
                  <CartesianGrid stroke="#273449" strokeDasharray="3 3" />
                  <XAxis dataKey="name" stroke="#94A3B8" fontSize={11} />
                  <YAxis stroke="#94A3B8" fontSize={10} allowDecimals={false} width={30} />
                  <Tooltip contentStyle={tooltipStyle} cursor={{ fill: '#ffffff10' }} />
                  <Bar dataKey="count" name="Deployments" radius={[4, 4, 0, 0]}>
                    {depBars.map((d) => <Cell key={d.name} fill={depColors[d.name]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
            <div className="card p-4 lg:col-span-2">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-semibold">Recent incidents</h3>
                <Link to="/incidents" className="text-xs text-indigo-300 hover:underline">View all</Link>
              </div>
              <IncidentTable incidents={recent.data?.data?.incidents} />
            </div>
          </section>

          <section className="mt-6">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold">Services</h2>
              <Link to="/services" className="text-xs text-indigo-300 hover:underline">Manage services</Link>
            </div>
            {services.length === 0 ? (
              <EmptyState title="No services yet" description="Register a service, or run the seed script for demo data." />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {services.map((s) => <ServiceCard key={s._id} service={s} />)}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
