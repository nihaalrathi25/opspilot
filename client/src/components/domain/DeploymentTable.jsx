import { Link } from 'react-router-dom';
import StatusBadge from '../ui/StatusBadge';
import EmptyState from '../ui/EmptyState';
import { formatDateTime } from '../../utils/format';

export default function DeploymentTable({ deployments, showService = true }) {
  if (!deployments?.length) return <EmptyState title="No deployments found" description="Create a simulated deployment to see it here." compact />;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px]">
        <thead>
          <tr className="border-b border-line">
            <th className="th">Version</th>
            {showService && <th className="th">Service</th>}
            <th className="th">Environment</th>
            <th className="th">Status</th>
            <th className="th">Branch</th>
            <th className="th">Started</th>
          </tr>
        </thead>
        <tbody>
          {deployments.map((d) => (
            <tr key={d._id} className="border-b border-line/60 last:border-0 hover:bg-white/[0.03]">
              <td className="td">
                <Link to={`/deployments/${d._id}`} className="font-medium hover:text-indigo-300">
                  v{d.version}
                </Link>
              </td>
              {showService && <td className="td text-muted">{d.service?.name || '-'}</td>}
              <td className="td text-muted">{d.environment}</td>
              <td className="td"><StatusBadge value={d.status} /></td>
              <td className="td text-muted">{d.branch}</td>
              <td className="td text-muted">{formatDateTime(d.startedAt || d.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
