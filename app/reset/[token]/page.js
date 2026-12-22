import AuthForm from '@/components/AuthForm';

export const metadata = { title: 'Choose a new password', robots: { index: false } };

export default async function Reset({ params }) {
  const { token } = await params;
  return <div className="container"><AuthForm mode="reset" token={token} /></div>;
}
