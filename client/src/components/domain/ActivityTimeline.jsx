import { Bot, CheckCircle2, ClipboardList, FileText, Flag, Play, Rocket, ShieldAlert, UserPlus, Wrench } from 'lucide-react';
import EmptyState from '../ui/EmptyState';
import { formatDateTime } from '../../utils/format';

const ICONS = {
  incident_created: ShieldAlert,
  engineer_assigned: UserPlus,
  severity_changed: Flag,
  status_changed: Play,
  investigation_started: Play,
  investigation_note: FileText,
  resolution_note: FileText,
  runbook_attached: ClipboardList,
  runbook_step_completed: CheckCircle2,
  runbook_step_reopened: Wrench,
  service_recovered: CheckCircle2,
  deployment_linked: Rocket,
  deployment_rolled_back: Rocket,
  incident_resolved: CheckCircle2,
};

// Events arrive from the API already in chronological order. We only display them.
export default function ActivityTimeline({ events }) {
  if (!events?.length) return <EmptyState title="No activity yet" compact />;
  return (
    <ol className="relative ml-3 border-l border-line">
      {events.map((e) => {
        const Icon = ICONS[e.eventType] || FileText;
        return (
          <li key={e._id} className="mb-5 ml-5 last:mb-0">
            <span className="absolute -left-3 flex h-6 w-6 items-center justify-center rounded-full border border-line bg-card text-indigo-300">
              <Icon size={13} />
            </span>
            <p className="text-sm">{e.description}</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
              {e.performedBy ? e.performedBy.name : (<><Bot size={12} /> System</>)}
              <span>&middot;</span>
              {formatDateTime(e.createdAt)}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
