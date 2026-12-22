import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getBooking } from '@/lib/server';
import AutoRefresh from '@/components/AutoRefresh';
import { SHOP } from '@/lib/config';
import { fmtDateLong, fmtTime, rupees } from '@/lib/time';

export const dynamic = 'force-dynamic';
export const metadata = { title: `Your booking | ${SHOP.name}`, robots: { index: false } };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const STATES = {
  confirmed: { icon: '✅', title: 'Booking confirmed', cls: 'ok', text: 'Show this page (or your booking ID) at the counter.' },
  checked_in: { icon: '🎮', title: 'Checked in. Enjoy your game!', cls: 'ok', text: '' },
  pending: { icon: '⏳', title: 'Confirming your payment…', cls: 'warn', text: 'This usually takes a few seconds. This page updates by itself. If you already paid, please wait and do not pay again.' },
  expired: { icon: '⌛', title: 'This booking was not completed', cls: 'bad', text: 'The payment window ran out and the slot was released. If money was deducted, it is refunded automatically by your bank within 5–7 working days, or call the shop.' },
  needs_refund: { icon: '↩️', title: 'Refund in progress', cls: 'warn', text: 'The shop will refund this booking to your original payment method. It reaches you in 5–7 working days.' },
  refunded: { icon: '↩️', title: 'Refunded', cls: 'ok', text: 'Your money has been refunded. It reaches your account in 5–7 working days.' },
  cancelled: { icon: '🚫', title: 'Booking cancelled', cls: 'bad', text: '' },
  no_show: { icon: '🚫', title: 'Marked as missed', cls: 'bad', text: 'The group did not arrive in time and the slot was released.' },
};

export default async function BookingPage({ params }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  let b;
  try {
    b = await getBooking(id);
  } catch (e) {
    throw new Error('Could not load booking'); // temporary database problem, not a missing booking
  }
  if (!b) notFound();

  const st = STATES[b.status] || STATES.pending;
  const code = b.id.slice(0, 8).toUpperCase();
  const when = `${fmtDateLong(b.start_at)}, ${fmtTime(b.start_at)} to ${fmtTime(b.end_at)}`;
  const shareText =
    `Gaming slot at ${SHOP.name}: ${b.console_type}, ${b.players} player(s), ${when}. Booking ID ${code}.`;

  return (
    <div className="container">
      {b.status === 'pending' && <AutoRefresh />}
      <div className="card">
        <div className="hero-status">
          <div className="big">{st.icon}</div>
          <h1>{st.title}</h1>
          {st.text && <p className="muted">{st.text}</p>}
        </div>

        <div style={{ textAlign: 'center' }}>
          <div className="muted small">Booking ID</div>
          <div className="code">{code}</div>
        </div>

        <dl className="kv">
          <dt>Name</dt><dd>{b.customer_name}</dd>
          <dt>Console</dt><dd>{b.console_name}</dd>
          <dt>When</dt><dd>{when}</dd>
          <dt>Players</dt><dd>{b.players}</dd>
          <dt>Paid</dt><dd>{rupees(b.amount_paise)}</dd>
        </dl>

        {(b.status === 'confirmed' || b.status === 'checked_in') && (
          <>
            <div className="notice warn">
              Please arrive on time. If your group is more than 15 minutes late the slot may be given away.
              Unused time is not refunded.
            </div>
            <a
              className="btn ghost block"
              style={{ display: 'block', textAlign: 'center', textDecoration: 'none' }}
              href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
              target="_blank" rel="noreferrer"
            >
              Share on WhatsApp
            </a>
          </>
        )}
      </div>
      <p><Link href="/">← Book another slot</Link> · Need help? Call {SHOP.phone}</p>
    </div>
  );
}
