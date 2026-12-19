import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Bell, ChevronDown, LogOut, Menu, Plus, Search, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useEnvironment } from '../../context/EnvContext';
import useFetch from '../../hooks/useFetch';
import { dashboardApi } from '../../services/api';
import { ENVIRONMENTS } from '../../utils/format';

const CRUMBS = { services: 'Services', incidents: 'Incidents', deployments: 'Deployments', runbooks: 'Runbooks', analytics: 'Analytics', team: 'Team', settings: 'Settings' };

function Breadcrumbs() {
  const parts = useLocation().pathname.split('/').filter(Boolean);
  if (!parts.length) return <span className="text-sm font-medium">Overview</span>;
  return (
    <nav className="flex items-center gap-1.5 text-sm" aria-label="Breadcrumb">
      <Link to="/" className="text-muted hover:text-ink">Home</Link>
      <span className="text-muted">/</span>
      {parts[1] ? <Link to={`/${parts[0]}`} className="text-muted hover:text-ink">{CRUMBS[parts[0]]}</Link> : <span className="font-medium">{CRUMBS[parts[0]]}</span>}
      {parts[1] && (<><span className="text-muted">/</span><span className="font-medium">Details</span></>)}
    </nav>
  );
}

export default function Topbar({ onMenu }) {
  const { user, logout, canWrite, isAdmin } = useAuth();
  const { environment, setEnvironment } = useEnvironment();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [menu, setMenu] = useState(null); // 'create' | 'user' | null
  // Notification indicator = number of active incidents, refreshed every 30s.
  const { data } = useFetch(() => dashboardApi.overview(), [], { pollMs: 30000 });
  const active = data?.data?.activeIncidents || 0;

  const search = (e) => {
    e.preventDefault();
    if (query.trim()) navigate(`/incidents?search=${encodeURIComponent(query.trim())}`);
  };
  const go = (path) => { setMenu(null); navigate(path); };

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-line bg-bg/90 px-4 backdrop-blur">
      <button className="rounded p-1.5 text-muted hover:bg-white/10 lg:hidden" onClick={onMenu} aria-label="Open menu"><Menu size={20} /></button>
      <div className="hidden min-w-0 sm:block"><Breadcrumbs /></div>

      <form onSubmit={search} className="ml-auto hidden max-w-xs flex-1 md:block">
        <div className="relative">
          <Search size={15} className="absolute left-3 top-2.5 text-muted" />
          <input className="input pl-9" placeholder="Search incidents..." value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search incidents" />
        </div>
      </form>

      <select className="input ml-auto w-auto py-1.5 md:ml-0" value={environment} onChange={(e) => setEnvironment(e.target.value)} aria-label="Environment">
        <option value="">All environments</option>
        {ENVIRONMENTS.map((e) => <option key={e}>{e}</option>)}
      </select>

      <Link to="/incidents?active=true" className="relative rounded p-2 text-muted hover:bg-white/10 hover:text-ink" aria-label={`${active} active incidents`} title={`${active} active incidents`}>
        <Bell size={18} />
        {active > 0 && <span className="absolute right-0.5 top-0.5 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold">{active}</span>}
      </Link>

      {canWrite && (
        <div className="relative">
          <button className="btn-primary px-3 py-1.5" onClick={() => setMenu(menu === 'create' ? null : 'create')}>
            <Plus size={16} /> <span className="hidden sm:inline">Create</span>
          </button>
          {menu === 'create' && (
            <div className="card absolute right-0 mt-2 w-44 p-1 shadow-xl">
              {[
                ['New incident', '/incidents?new=1'],
                ['New deployment', '/deployments?new=1'],
                ['New runbook', '/runbooks?new=1'],
                ['Register service', '/services?new=1'],
              ].map(([label, path]) => (
                <button key={label} className="block w-full rounded px-3 py-2 text-left text-sm hover:bg-white/10" onClick={() => go(path)}>{label}</button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="relative">
        <button className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-white/10" onClick={() => setMenu(menu === 'user' ? null : 'user')}>
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/30 text-xs font-semibold">{user?.name?.[0]?.toUpperCase() || <User size={14} />}</span>
          <ChevronDown size={14} className="hidden text-muted sm:block" />
        </button>
        {menu === 'user' && (
          <div className="card absolute right-0 mt-2 w-56 p-1 shadow-xl">
            <div className="border-b border-line px-3 py-2">
              <p className="truncate text-sm font-medium">{user?.name}</p>
              <p className="truncate text-xs text-muted">{user?.email}</p>
              <p className="mt-1 text-[11px] uppercase tracking-wide text-indigo-300">{user?.role}{isAdmin ? ' (full access)' : ''}</p>
            </div>
            <button className="block w-full rounded px-3 py-2 text-left text-sm hover:bg-white/10" onClick={() => go('/settings')}>Profile settings</button>
            <button className="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm text-danger hover:bg-white/10" onClick={logout}><LogOut size={14} /> Log out</button>
          </div>
        )}
      </div>
    </header>
  );
}
