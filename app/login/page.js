import { redirect } from 'next/navigation';
import AuthForm from '@/components/AuthForm';
import { currentUser } from '@/lib/session';

export const metadata = { title: 'Log in', robots: { index: false } };

export default async function Login({ searchParams }) {
  const sp = await searchParams;
  const next = typeof sp?.next === 'string' ? sp.next : '/';
  if (await currentUser()) redirect(next.startsWith('/') && !next.startsWith('//') ? next : '/');
  return <div className="container"><AuthForm mode="login" next={next} /></div>;
}
