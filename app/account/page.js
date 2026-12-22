import { redirect } from 'next/navigation';
import Link from 'next/link';
import { currentUser } from '@/lib/session';
import { query } from '@/lib/db';
import { BOOKING_SELECT } from '@/lib/server';
import AccountForms from '@/components/AccountForms';
import { fmtDateLong, fmtTime, rupees } from '@/lib/time';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'My bookings', robots: { index: false } };

const STATUS = {
  pending: ['Waiting for payment', 'amber'],
  confirmed: ['Booked', 'green'],
  checked_in: ['Playing', 'green'],
  no_show: ['Missed', 'red'],
  cancelled: ['Cancelled', 'red'],
  needs_refund: ['Refund in progress', 'amber'],
  refunded: ['Refunded', 'violet'],
};

function Row({ b }) {
  const [label, tone] = STATUS[b.status] || [b.status, ''];
  return (
    <div className="bk-row">
      <div className="info">
        <div className="when">{fmtDateLong(b.start_at)} · {fmtTime(b.start_at)} – {fmtTime(b.end_at)}</div>
        <div className="muted small">
          {b.console_name} · {b.players} {b.players === 1 ? 'player' : 'players'} · {rupees(b.amount_paise)}
        </div>
      </div>
      <span className={`badge ${tone}`}>{label}</span>
      <div className="acts">
        <Link className="btn ghost sm" href={`/booking/${b.id}`}>View</Link>
        <Link className="btn sm" href={`/?again=${b.id}`}>Book again</Link>
      </div>
    </div>
  );
}

export default async function Account() {
  const user = await currentUser();
  if (!user) redirect('/login?next=/account');

  const rows = await query(
    `${BOOKING_SELECT} WHERE b.user_id = ? AND b.status <> 'expired' ORDER BY b.start_at DESC LIMIT 100`, [user.id]
  );
  const now = Date.now();
  const isUpcoming = (b) => ['pending', 'confirmed', 'checked_in'].includes(b.status) && Date.parse(b.end_at) >= now;
  const upcoming = rows.filter(isUpcoming).reverse(); // soonest first
  const past = rows.filter((b) => !isUpcoming(b));

  return (
    <div className="container">
      <h1>Hi {user.name.split(' ')[0]}</h1>

      <h2>Upcoming</h2>
      {upcoming.length === 0 ? (
        <div className="card"><p className="muted" style={{ margin: 0 }}>Nothing booked yet. <Link href="/">Book a slot</Link></p></div>
      ) : (
        <div className="card bk-list">{upcoming.map((b) => <Row key={b.id} b={b} />)}</div>
      )}

      {past.length > 0 && (
        <>
          <h2>Past bookings</h2>
          <div className="card bk-list">{past.map((b) => <Row key={b.id} b={b} />)}</div>
        </>
      )}

      <h2>Your account</h2>
      <AccountForms user={user} />
    </div>
  );
}
