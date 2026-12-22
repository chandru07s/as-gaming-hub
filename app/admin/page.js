import { isAdmin } from '@/lib/auth';
import { istDateString } from '@/lib/time';
import { isDemoMode, DEMO_ADMIN_PASSWORD } from '@/lib/mode';
import AdminLogin from '@/components/AdminLogin';
import AdminTabs from '@/components/AdminTabs';
import AdminDashboard from '@/components/AdminDashboard';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  if (!(await isAdmin())) return <AdminLogin demoPassword={isDemoMode() ? DEMO_ADMIN_PASSWORD : null} />;
  return (
    <>
      <AdminTabs active="today" />
      <AdminDashboard initialDate={istDateString()} />
    </>
  );
}
