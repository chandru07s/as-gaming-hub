import './globals.css';
import Link from 'next/link';
import { SHOP } from '@/lib/config';
import { isDemoMode } from '@/lib/mode';

export const metadata = {
  title: `${SHOP.name} | Book your gaming slot`,
  description: `Book PS2 and PS4 gaming slots at ${SHOP.name}. Pick a time, pay online, and play.`,
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#060914',
};

export default function RootLayout({ children }) {
  const demo = isDemoMode();
  return (
    <html lang="en">
      <body>
        {demo && (
          <div className="demo-bar">
            DEMO MODE: payments are simulated, no real money is charged
          </div>
        )}
        <header className="site-header">
          <div className="inner">
            <Link href="/" className="brand">
              <span className="logo">A&amp;S</span>
              <span>
                <div className="brand-name">{SHOP.name}</div>
                <div className="brand-tag">{SHOP.tagline}</div>
              </span>
            </Link>
            <nav>
              <Link href="/">Book</Link>
              <Link href="/contact">Contact</Link>
            </nav>
          </div>
        </header>

        <main>{children}</main>

        <footer className="site-footer">
          <div className="inner">
            <div className="links">
              <Link href="/terms">Terms &amp; Conditions</Link>
              <Link href="/refund-policy">Refund &amp; Cancellation</Link>
              <Link href="/privacy">Privacy Policy</Link>
              <Link href="/contact">Contact Us</Link>
            </div>
            <div>© {new Date().getFullYear()} {SHOP.name}. Online payments are processed securely by Razorpay.</div>
          </div>
        </footer>
      </body>
    </html>
  );
}
