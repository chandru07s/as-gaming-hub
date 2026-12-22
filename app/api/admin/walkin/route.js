import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { query, run, isSlotTaken } from '@/lib/db';
import { releaseExpiredHolds, getBooking } from '@/lib/server';
import { getPriceRupees } from '@/lib/pricing';
import { DURATIONS } from '@/lib/config';

const fail = (error, status = 400) => NextResponse.json({ error }, { status });

// POST { consoleId, players, minutes, paymentMethod: 'cash'|'upi_qr', name? }
// A walk-in is prepaid at the counter, and the session starts right now.
export async function POST(req) {
  if (!(await isAdmin())) return fail('Not logged in', 401);

  let b = {};
  try { b = await req.json(); } catch {}
  const players = Number(b.players);
  const minutes = Number(b.minutes);
  const consoleId = Number(b.consoleId);
  if (!['cash', 'upi_qr'].includes(b.paymentMethod)) return fail('Choose how the customer paid');
  if (!DURATIONS.includes(minutes)) return fail('Invalid duration');

  try {
    await releaseExpiredHolds();
    const c = (await query(`SELECT * FROM consoles WHERE id = ? AND active = 1`, [consoleId]))[0];
    if (!c) return fail('Unknown console');
    if (!Number.isInteger(players) || players < 1 || players > c.controllers) {
      return fail(`${c.name} has only ${c.controllers} controllers`);
    }

    const rupees = getPriceRupees(c.type, minutes, players);
    if (!rupees) return fail('Invalid players');

    const start = new Date(Math.floor(Date.now() / 60_000) * 60_000);
    const end = new Date(start.getTime() + minutes * 60_000);
    const id = crypto.randomUUID();

    try {
      await run(
        `INSERT INTO bookings (id, console_id, customer_name, players, minutes, start_at, end_at,
           amount_paise, status, source, payment_method, checked_in_at)
         VALUES (?,?,?,?,?,?,?,?, 'checked_in','walkin',?,?)`,
        [id, c.id, String(b.name || '').trim().slice(0, 60) || 'Walk-in', players, minutes,
          start.toISOString(), end.toISOString(), rupees * 100, b.paymentMethod, start.toISOString()]
      );
    } catch (e) {
      if (isSlotTaken(e)) {
        return fail(`${c.name} is in use or booked during this time. Try a shorter time or another console.`, 409);
      }
      throw e;
    }
    return NextResponse.json({ booking: await getBooking(id), rupees });
  } catch (e) {
    console.error('walkin', e);
    return fail('Could not add walk-in', 500);
  }
}
