import { redirect } from 'next/navigation';
import BookingFlow from '@/components/BookingFlow';
import { currentUser } from '@/lib/session';
import { query } from '@/lib/db';
import { CONSOLE_TYPES, DURATIONS } from '@/lib/config';
import { playerOptions } from '@/lib/pricing';
import { getLiveStatus } from '@/lib/server';

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAID = `('confirmed','checked_in','no_show','cancelled','needs_refund','refunded')`;

// Only use a remembered setup if it is still a valid choice (the shop may have changed its consoles).
const usable = (s) =>
  s && CONSOLE_TYPES.includes(s.type) && DURATIONS.includes(s.minutes) &&
  playerOptions(s.type).includes(s.players) ? { type: s.type, players: s.players, minutes: s.minutes } : null;

export default async function Home({ searchParams }) {
  const user = await currentUser();
  if (!user) redirect('/login?next=/');

  const sp = await searchParams;
  const setupOf = async (where, args) => usable((await query(
    `SELECT c.type AS type, b.players AS players, b.minutes AS minutes
     FROM bookings b JOIN consoles c ON c.id = b.console_id WHERE ${where} ORDER BY b.created_at DESC LIMIT 1`, args
  ))[0]);

  // "Book again" link from My bookings: apply that booking's setup straight away.
  const again = typeof sp?.again === 'string' && UUID.test(sp.again)
    ? await setupOf('b.id = ? AND b.user_id = ?', [sp.again, user.id]) : null;
  // Otherwise offer the most recent setup this customer actually paid for.
  const last = again ? null : await setupOf(`b.user_id = ? AND b.status IN ${PAID}`, [user.id]);

  const status = await getLiveStatus().catch(() => null); // the strip is a nice-to-have: never block booking
  return <BookingFlow user={user} initial={again} last={last} status={status} />;
}
