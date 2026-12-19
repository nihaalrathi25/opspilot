import { NavLink } from 'react-router-dom';
import { BarChart3, ClipboardList, Gauge, Globe, Rocket, Server, Settings, ShieldAlert, Users, X } from 'lucide-react';

const NAV = [
  { to: '/', label: 'Overview', icon: Gauge, end: true },
  { to: '/services', label: 'Services', icon: Server },
  { to: '/incidents', label: 'Incidents', icon: ShieldAlert },
  { to: '/deployments', label: 'Deployments', icon: Rocket },
  { to: '/runbooks', label: 'Runbooks', icon: ClipboardList },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/team', label: 'Team', icon: Users },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export default function Sidebar({ open, onClose }) {
  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={onClose} />}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-60 flex-col border-r border-line bg-sidebar transition-transform lg:static lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-line px-4">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-sm font-bold">O</div>
            <span className="text-base font-semibold">OpsPilot</span>
          </div>
          <button className="rounded p-1 text-muted hover:bg-white/10 lg:hidden" onClick={onClose} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={onClose}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
                  isActive ? 'bg-primary/15 text-indigo-200' : 'text-muted hover:bg-white/5 hover:text-ink'
                }`
              }
            >
              <Icon size={17} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="space-y-2 border-t border-line p-3">
          <a href="/status" target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted hover:bg-white/5 hover:text-ink">
            <Globe size={17} /> Public status page
          </a>
          <p className="px-3 text-[10px] leading-snug text-muted">Simulated cloud environment. No real infrastructure is monitored.</p>
        </div>
      </aside>
    </>
  );
}
