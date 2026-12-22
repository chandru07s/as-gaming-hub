export const metadata = {
  title: 'Owner dashboard',
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }) {
  return <div className="container wide">{children}</div>;
}
