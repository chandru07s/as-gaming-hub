import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { query } from '@/lib/db';
import { releaseExpiredHolds, BOOKING_SELECT } from '@/lib/server';
import { istDateString, isValidDateString, istMoment, addDays } from '@/lib/time';

export const dynamic = 'force-dynamic';

// GET /api/admin/bookings?date=YYYY-MM-DD  (defaults to today)
export async function GET(req) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Not logged in' }, { status: 401 });

  const q = new URL(req.url).searchParams.get('date');
  const date = isValidDateString(q) ? q : istDateString();

  try {
    await releaseExpiredHolds();
    const from = istMoment(date, 0).toISOString();
    const to = istMoment(addDays(date, 1), 0).toISOString();

    const [consoles, bookings, refunds] = await Promise.all([
      query(`SELECT * FROM consoles WHERE active = 1 ORDER BY type DESC, controllers DESC, id`),
      query(`${BOOKING_SELECT} WHERE b.start_at >= ? AND b.start_at < ? AND b.status <> 'expired' ORDER BY b.start_at`, [from, to]),
      query(`${BOOKING_SELECT} WHERE b.status = 'needs_refund' ORDER BY b.created_at DESC LIMIT 50`),
    ]);

    return NextResponse.json({ date, now: new Date().toISOString(), consoles, bookings, refunds });
  } catch (e) {
    console.error('admin bookings', e);
    return NextResponse.json({ error: 'Could not load bookings' }, { status: 500 });
  }
}
