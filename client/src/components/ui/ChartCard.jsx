import EmptyState from './EmptyState';

// A titled card that wraps a chart. Shows an empty message when there is no data.
export default function ChartCard({ title, subtitle, empty, emptyText = 'No data yet', children, height = 240 }) {
  return (
    <div className="card p-4">
      <div className="mb-3">
        <h3 className="text-sm font-semibold">{title}</h3>
        {subtitle && <p className="text-xs text-muted">{subtitle}</p>}
      </div>
      {empty ? <EmptyState title={emptyText} compact /> : <div style={{ height }}>{children}</div>}
    </div>
  );
}
