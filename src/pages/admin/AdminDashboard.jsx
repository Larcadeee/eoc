import { useAuth } from '../../context/AuthContext';
import SitRepDashboard from '../../components/dashboard/SitRepDashboard';

export default function AdminDashboard() {
  const { profile, signOut } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50 p-6 sm:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* SitRep Operations Dashboard */}
        <SitRepDashboard />
      </div>
    </div>
  );
}
