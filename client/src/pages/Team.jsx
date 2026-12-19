import toast from 'react-hot-toast';
import PageHeader from '../components/ui/PageHeader';
import ErrorState from '../components/ui/ErrorState';
import LoadingSkeleton from '../components/ui/LoadingSkeleton';
import EmptyState from '../components/ui/EmptyState';
import useFetch from '../hooks/useFetch';
import { useAuth } from '../context/AuthContext';
import { errorMessage, usersApi } from '../services/api';
import { formatDate } from '../utils/format';

const ROLE_HELP = {
  admin: 'Manages users, services, deployments and incidents. Can trigger simulations.',
  engineer: 'Manages incidents, runbooks and services they maintain.',
  viewer: 'Read-only access to dashboards, incidents and services.',
};

export default function Team() {
  const { user, isAdmin, canWrite } = useAuth();
  // The backend only lists users to admins and engineers; viewers get a 403 (so we do not even ask).
  const { data, loading, error, reload } = useFetch(() => (canWrite ? usersApi.list() : Promise.resolve(null)), [canWrite]);

  const changeRole = async (u, role) => {
    try {
      await usersApi.setRole(u._id, role);
      toast.success(`${u.name} is now ${role}`);
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <div>
      <PageHeader title="Team" subtitle="People and their roles." />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {Object.entries(ROLE_HELP).map(([role, text]) => (
          <div key={role} className="card p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-indigo-300">{role}</p>
            <p className="mt-1 text-xs text-muted">{text}</p>
          </div>
        ))}
      </div>

      {!canWrite ? (
        <EmptyState title="Team list is not available to viewers" description={`You are signed in as ${user.name} (viewer).`} />
      ) : error ? <ErrorState message={error} onRetry={reload} /> : loading && !data ? <LoadingSkeleton rows={4} /> : (
        <div className="card overflow-x-auto p-2">
          <table className="w-full min-w-[520px]">
            <thead><tr className="border-b border-line"><th className="th">Name</th><th className="th">Email</th><th className="th">Role</th><th className="th">Joined</th></tr></thead>
            <tbody>
              {data.data.users.map((u) => (
                <tr key={u._id} className="border-b border-line/60 last:border-0">
                  <td className="td font-medium">{u.name}{u._id === user.id && <span className="ml-2 text-xs text-muted">(you)</span>}</td>
                  <td className="td text-muted">{u.email}</td>
                  <td className="td">
                    {isAdmin && u._id !== user.id ? (
                      <select className="input w-auto py-1" value={u.role} onChange={(e) => changeRole(u, e.target.value)} aria-label={`Role for ${u.name}`}>
                        <option>admin</option><option>engineer</option><option>viewer</option>
                      </select>
                    ) : <span className="capitalize">{u.role}</span>}
                  </td>
                  <td className="td text-muted">{formatDate(u.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
