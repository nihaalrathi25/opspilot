import { AlertTriangle } from 'lucide-react';

export default function ErrorState({ message, onRetry }) {
  return (
    <div className="card flex flex-col items-center py-12 text-center">
      <AlertTriangle className="mb-3 text-danger" size={28} />
      <p className="text-sm font-medium">Could not load this data</p>
      <p className="mt-1 text-xs text-muted">{message}</p>
      {onRetry && (
        <button className="btn-secondary mt-4" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}
