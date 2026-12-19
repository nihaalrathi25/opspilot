// Pulsing placeholder blocks shown while data loads.
export function Skeleton({ className = '' }) {
  return <div className={`animate-pulse rounded-lg bg-line/60 ${className}`} />;
}

export default function LoadingSkeleton({ rows = 4, cards = false }) {
  if (cards) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: rows }).map((_, i) => (
          <Skeleton key={i} className="h-40" />
        ))}
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-12" />
      ))}
    </div>
  );
}
