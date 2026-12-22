import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { releaseExpiredHolds, eligibleConsoles } from '@/lib/server';
import {
  HOURS, SLOT_STEP_MIN, MIN_LEAD_MIN, BOOK_AHEAD_DAYS, CONSOLE_TYPES, DURATIONS,
} from '@/lib/config';
import { playerOptions } from '@/lib/pricing';
import { istDateString, isValidDateString, istMoment, addDays, fmtTime } from '@/lib/time';

export const dynamic = 'force-dynamic';

// GET /api/availability?type=PS4&date=2026-12-25&minutes=60&players=3
// Every possible start time that day, and whether a console that fits the group is free.
export async function GET(req) {
  const q = new URL(req.url).searchParams;
  const type = q.get('type');
  const date = q.get('date');
  const minutes = Number(q.get('minutes'));
  const players = Number(q.get('players') || 1);

  if (
    !CONSOLE_TYPES.includes(type) || !DURATIONS.includes(minutes) || !isValidDateString(date) ||
    !playerOptions(type).includes(players)
  ) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
  const today = istDateString();
  if (date < today || date > addDays(today, BOOK_AHEAD_DAYS - 1)) {
    return NextResponse.json({ error: 'Date not open for booking' }, { status: 400 });
  }

  try {
    await releaseExpiredHolds();
    const ids = (await eligibleConsoles(type, players)).map((c) => c.id);

    const dayStart = istMoment(date, HOURS.open);
    const dayEnd = istMoment(date, HOURS.close);

    let busy = [];
    if (ids.length) {
      const rows = await query(
        `SELECT console_id, start_at, end_at FROM bookings
         WHERE console_id IN (${ids.map(() => '?').join(',')})
           AND status IN ('pending','confirmed','checked_in')
           AND start_at < ? AND end_at > ?`,
        [...ids, dayEnd.toISOString(), dayStart.toISOString()]
      );
      busy = rows.map((b) => ({ console_id: b.console_id, s: Date.parse(b.start_at), e: Date.parse(b.end_at) }));
    }

    const earliest = Date.now() + MIN_LEAD_MIN * 60_000;
    const lastOffset = (HOURS.close - HOURS.open) * 60 - minutes;
    const slots = [];
    for (let off = 0; off <= lastOffset; off += SLOT_STEP_MIN) {
      const s = dayStart.getTime() + off * 60_000;
      const e = s + minutes * 60_000;
      const past = s < earliest;
      const free = past ? 0 : ids.filter((id) => !busy.some((b) => b.console_id === id && b.s < e && b.e > s)).length;
      slots.push({
        iso: new Date(s).toISOString(),
        label: fmtTime(new Date(s)),
        free,
        state: past ? 'past' : free === 0 ? 'full' : 'free',
      });
    }

    return NextResponse.json({ slots, totalConsoles: ids.length });
  } catch (e) {
    console.error('availability', e);
    return NextResponse.json({ error: 'Could not load slots. Please try again.' }, { status: 500 });
  }
}
