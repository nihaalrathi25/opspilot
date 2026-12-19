import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CheckCircle2, Clock, Percent, Rocket, ShieldAlert, Timer } from 'lucide-react';
import PageHeader, { SimulatedTag } from '../components/ui/PageHeader';
import MetricCard from '../components/ui/MetricCard';
import ChartCard from '../components/ui/ChartCard';
import ErrorState from '../components/ui/ErrorState';
import LoadingSkeleton from '../components/ui/LoadingSkeleton';
import useFetch from '../hooks/useFetch';
import { analyticsApi } from '../services/api';
import { SEVERITY_COLORS, formatDuration, pct } from '../utils/format';

const tooltipStyle = { background: '#151F32', border: '1px solid #273449', borderRadius: 8, fontSize: 12 };

export default function Analytics() {
  const inc = useFetch(() => analyticsApi.incidents(), []);
  const dep = useFetch(() => analyticsApi.deployments(), []);
  const avail = useFetch(() => analyticsApi.availability({ days: 7 }), []);

  const error = inc.error || dep.error || avail.error;
  if (error) return <ErrorState message={error} onRetry={() => [inc, dep, avail].forEach((r) => r.reload())} />;
  if (!inc.data || !dep.data || !avail.data) return <LoadingSkeleton rows={6} />;

  const i = inc.data.data;
  const d = dep.data.data;
  const a = avail.data.data;
  const measured = a.services.filter((s) => s.availability !== null);
  const sevData = i.bySeverity.filter((s) => s.count > 0);
  const depData = [
    { name: 'Successful', count: d.counts.Successful, fill: '#10B981' },
    { name: 'Failed', count: d.counts.Failed, fill: '#EF4444' },
    { name: 'Rolled Back', count: d.counts['Rolled Back'], fill: '#F59E0B' },
  ];

  return (
    <div>
      <PageHeader title="Reliability analytics" subtitle="Calculated from incident, deployment and simulated health records in MongoDB." actions={<SimulatedTag />} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <MetricCard label="Total incidents" value={i.totalIncidents} icon={ShieldAlert} />
        <MetricCard label="Resolved" value={i.resolvedIncidents} icon={CheckCircle2} tone="success" />
        <MetricCard label="MTTR" value={i.mttrMinutes === null ? 'No data' : formatDuration(i.mttrMinutes)} icon={Timer} hint={i.mttrMinutes === null ? 'No resolved incidents yet' : 'Creation to resolution'} />
        <MetricCard label="Deploy success" value={pct(d.successRate)} icon={Rocket} hint={d.completed ? `${d.completed} completed` : 'No completed deployments'} />
        <MetricCard label="Deployments" value={d.total} icon={Clock} />
        <MetricCard label="Avg availability" value={measured.length ? pct(measured.reduce((n, s) => n + s.availability, 0) / measured.length, 2) : 'No data'} icon={Percent} hint="Last 7 days, simulated" />
      </div>

      <section className="mt-6 grid gap-4 lg:grid-cols-2">
        <ChartCard title="Incident trend" subtitle="Incidents created per month (last 6 months)" empty={!i.totalIncidents} emptyText="No incidents recorded yet">
          <ResponsiveContainer>
            <LineChart data={i.byMonth}>
              <CartesianGrid stroke="#273449" strokeDasharray="3 3" />
              <XAxis dataKey="month" stroke="#94A3B8" fontSize={11} />
              <YAxis stroke="#94A3B8" fontSize={11} allowDecimals={false} width={30} />
              <Tooltip contentStyle={tooltipStyle} />
              <Line type="monotone" dataKey="count" name="Incidents" stroke="#6366F1" strokeWidth={2} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Severity distribution" subtitle="Incidents by severity" empty={!sevData.length} emptyText="No incidents recorded yet">
          <ResponsiveContainer>
            <PieChart>
              <Pie data={sevData} dataKey="count" nameKey="severity" innerRadius={50} outerRadius={85} paddingAngle={2} label={({ severity, count }) => `${severity} (${count})`} labelLine={false} fontSize={11}>
                {sevData.map((s) => <Cell key={s.severity} fill={SEVERITY_COLORS[s.severity]} stroke="none" />)}
              </Pie>
              <Tooltip contentStyle={tooltipStyle} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Service availability (7 days)" subtitle="Simulated. Only Down time counts as downtime; Maintenance is excluded." empty={!measured.length} emptyText="No health history yet" height={260}>
          <ResponsiveContainer>
            <BarChart data={measured} layout="vertical" margin={{ left: 10 }}>
              <CartesianGrid stroke="#273449" strokeDasharray="3 3" />
              <XAxis type="number" domain={[Math.min(95, Math.floor(Math.min(...measured.map((s) => s.availability)))), 100]} stroke="#94A3B8" fontSize={11} unit="%" />
              <YAxis type="category" dataKey="name" stroke="#94A3B8" fontSize={11} width={130} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v) => `${v}%`} cursor={{ fill: '#ffffff10' }} />
              <Bar dataKey="availability" name="Availability" fill="#10B981" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Deployment success / failure" subtitle={d.successRate === null ? 'No completed deployments yet' : `${d.successRate}% success rate`} empty={!d.completed} emptyText="No completed deployments yet" height={260}>
          <ResponsiveContainer>
            <BarChart data={depData}>
              <CartesianGrid stroke="#273449" strokeDasharray="3 3" />
              <XAxis dataKey="name" stroke="#94A3B8" fontSize={11} />
              <YAxis stroke="#94A3B8" fontSize={11} allowDecimals={false} width={30} />
              <Tooltip contentStyle={tooltipStyle} cursor={{ fill: '#ffffff10' }} />
              <Bar dataKey="count" name="Deployments" radius={[4, 4, 0, 0]}>
                {depData.map((x) => <Cell key={x.name} fill={x.fill} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </section>

      <section className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="card p-4">
          <h3 className="mb-3 text-sm font-semibold">Most frequently affected services</h3>
          {i.mostAffectedServices.length === 0 ? <p className="text-sm text-muted">No incidents recorded yet.</p> : (
            <ol className="space-y-2">
              {i.mostAffectedServices.map((s, idx) => (
                <li key={s.serviceId} className="flex items-center justify-between text-sm">
                  <span><span className="mr-2 text-muted">{idx + 1}.</span>{s.name} <span className="text-xs text-muted">({s.environment})</span></span>
                  <span className="font-medium">{s.count} incident{s.count === 1 ? '' : 's'}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
        <div className="card p-4">
          <h3 className="mb-3 text-sm font-semibold">How availability is calculated</h3>
          <ul className="list-disc space-y-1.5 pl-4 text-xs text-muted">
            {a.assumptions.map((t) => <li key={t}>{t}</li>)}
            <li>MTTR is the average of (resolved time minus created time) over resolved incidents.</li>
            <li>Deployment success rate = Successful / (Successful + Failed + Rolled Back).</li>
          </ul>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-xs">
              <thead><tr className="text-left text-muted"><th className="py-1 pr-2">Service</th><th className="pr-2">Availability</th><th>Downtime</th></tr></thead>
              <tbody>
                {a.services.map((s) => (
                  <tr key={s.serviceId} className="border-t border-line/60"><td className="py-1 pr-2">{s.name}</td><td className="pr-2">{pct(s.availability, 2)}</td><td>{formatDuration(s.downtimeMinutes)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
