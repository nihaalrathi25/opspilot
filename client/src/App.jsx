import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import AppLayout from './layouts/AppLayout';
import { Skeleton } from './components/ui/LoadingSkeleton';
import AuthPage from './pages/AuthPage';
import Overview from './pages/Overview';
import Services from './pages/Services';
import ServiceDetails from './pages/ServiceDetails';
import Incidents from './pages/Incidents';
import IncidentDetails from './pages/IncidentDetails';
import Deployments from './pages/Deployments';
import DeploymentDetails from './pages/DeploymentDetails';
import Runbooks from './pages/Runbooks';
import RunbookDetails from './pages/RunbookDetails';
import Analytics from './pages/Analytics';
import Team from './pages/Team';
import Settings from './pages/Settings';
import StatusPage from './pages/StatusPage';

// Pages inside here need a logged-in user. (The backend ALSO checks the token on every API call.)
function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-8"><Skeleton className="h-10 w-64" /></div>;
  return user ? children : <Navigate to="/login" replace />;
}

export default function App() {
  const { user } = useAuth();
  return (
    <Routes>
      {/* Public pages: no login needed */}
      <Route path="/status" element={<StatusPage />} />
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <AuthPage mode="login" />} />
      <Route path="/register" element={user ? <Navigate to="/" replace /> : <AuthPage mode="register" />} />

      {/* Private pages */}
      <Route element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
        <Route path="/" element={<Overview />} />
        <Route path="/services" element={<Services />} />
        <Route path="/services/:id" element={<ServiceDetails />} />
        <Route path="/incidents" element={<Incidents />} />
        <Route path="/incidents/:id" element={<IncidentDetails />} />
        <Route path="/deployments" element={<Deployments />} />
        <Route path="/deployments/:id" element={<DeploymentDetails />} />
        <Route path="/runbooks" element={<Runbooks />} />
        <Route path="/runbooks/:id" element={<RunbookDetails />} />
        <Route path="/analytics" element={<Analytics />} />
        <Route path="/team" element={<Team />} />
        <Route path="/settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
