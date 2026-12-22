'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

export default function AdminTabs({ active }) {
  const router = useRouter();
  async function logout() {
    await fetch('/api/admin/login', { method: 'DELETE' });
    router.push('/admin');
    router.refresh();
  }
  return (
    <div className="admin-bar">
      <div className="tabs" style={{ margin: 0 }}>
        <Link href="/admin" className={active === 'today' ? 'active' : ''}>Bookings</Link>
        <Link href="/admin/reports" className={active === 'reports' ? 'active' : ''}>Reports</Link>
        <Link href="/admin/customers" className={active === 'customers' ? 'active' : ''}>Customers</Link>
      </div>
      <span className="spacer" />
      <button className="btn ghost sm" onClick={logout}>Log out</button>
    </div>
  );
}
