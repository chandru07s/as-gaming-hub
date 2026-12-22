import { redirect } from 'next/navigation';
import { isAdmin } from '@/lib/auth';
import { query } from '@/lib/db';
import AdminTabs from '@/components/AdminTabs';
import CustomersAdmin from '@/components/CustomersAdmin';

export const dynamic = 'force-dynamic';

export default async function Customers() {
  if (!(await isAdmin())) redirect('/admin');
  const rows = await query(
    `SELECT u.id, u.name, u.email, u.phone, u.blocked, u.created_at,
       (SELECT COUNT(*) FROM bookings b WHERE b.user_id = u.id
          AND b.status IN ('confirmed','checked_in','no_show','cancelled','needs_refund','refunded')) AS bookings,
       (SELECT COUNT(*) FROM bookings b WHERE b.user_id = u.id AND b.status = 'no_show') AS missed
     FROM users u ORDER BY u.created_at DESC LIMIT 500`
  );
  return (
    <>
      <AdminTabs active="customers" />
      <CustomersAdmin initial={rows} />
    </>
  );
}
