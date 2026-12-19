import { Inbox } from 'lucide-react';

export default function EmptyState({ title = 'Nothing here yet', description, action, compact = false }) {
  return (
    <div className={`flex flex-col items-center justify-center text-center ${compact ? 'py-8' : 'py-16'}`}>
      <Inbox className="mb-3 text-muted" size={compact ? 24 : 32} />
      <p className="text-sm font-medium">{title}</p>
      {description && <p className="mt-1 max-w-sm text-xs text-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
