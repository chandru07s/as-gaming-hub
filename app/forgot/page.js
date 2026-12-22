import AuthForm from '@/components/AuthForm';

export const metadata = { title: 'Forgot password', robots: { index: false } };

export default function Forgot() {
  return <div className="container"><AuthForm mode="forgot" /></div>;
}
