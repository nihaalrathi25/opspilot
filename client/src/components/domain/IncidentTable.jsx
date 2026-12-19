import { Link } from 'react-router-dom';
import StatusBadge from '../ui/StatusBadge';
import EmptyState from '../ui/EmptyState';
import { timeAgo } from '../../utils/format';

export default function IncidentTable({ incidents, showService = true }) {
  if (!incidents?.length) return <EmptyState title="No incidents found" description="Try changing the filters, or create an incident." compact />;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px]">
        <thead>
          <tr className="border-b border-line">
            <th className="th">Incident</th>
            <th className="th">Severity</th>
            <th className="th">Status</th>
            {showService && <th className="th">Service</th>}
            <th className="th">Assignee</th>
            <th className="th">Created</th>
          </tr>
        </thead>
        <tbody>
          {incidents.map((i) => (
            <tr key={i._id} className="border-b border-line/60 last:border-0 hover:bg-white/[0.03]">
              <td className="td">
                <Link to={`/incidents/${i._id}`} className="font-medium hover:text-indigo-300">
                  {i.title}
                </Link>
                {i.source !== 'manual' && <span className="ml-2 text-[10px] uppercase text-muted">{i.source}</span>}
              </td>
              <td className="td"><StatusBadge value={i.severity} /></td>
              <td className="td"><StatusBadge value={i.status} /></td>
              {showService && <td className="td text-muted">{i.service?.name || '-'}</td>}
              <td className="td text-muted">{i.assignedTo?.name || 'Unassigned'}</td>
              <td className="td text-muted">{timeAgo(i.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
