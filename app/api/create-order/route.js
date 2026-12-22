import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { query, run, isSlotTaken } from '@/lib/db';
import { getRazorpay, releaseExpiredHolds, eligibleConsoles } from '@/lib/server';
import { isDemoMode } from '@/lib/mode';
import { getPriceRupees, playerOptions } from '@/lib/pricing';
import {
  HOURS, SLOT_STEP_MIN, HOLD_MINUTES, BOOK_AHEAD_DAYS, CONSOLE_TYPES, DURATIONS,
} from '@/lib/config';
import { istDateString, istMoment, addDays } from '@/lib/time';
import { currentUser } from '@/lib/session';
import { cleanName, isName, cleanPhone, isPhone } from '@/lib/validate';

const bad = (error, status = 400) => NextResponse.json({ error }, { status });

// POST { type, players, minutes, start (ISO), name, phone, agreedToTerms }  (customer must be logged in)
// The server picks a free console, holds the slot, and creates the Razorpay order
// (or a demo order when there are no real Razorpay keys).
export async function POST(req) {
  const user = await currentUser();
  if (!user) return bad('Please log in to book a slot.', 401);

  let body;
  try { body = await req.json(); } catch { return bad('Invalid request'); }

  const type = body.type;
  const players = Number(body.players);
  const minutes = Number(body.minutes);
  const name = cleanName(body.name);
  const phone = cleanPhone(body.phone);

  if (body.agreedToTerms !== true) return bad('Please accept the no-refund policy to continue.');
  if (!isName(name)) return bad('Please enter your name.');
  if (!isPhone(phone)) return bad('Enter a valid 10-digit mobile number.');
  if (!CONSOLE_TYPES.includes(type) || !DURATIONS.includes(minutes)) return bad('Invalid selection.');
  if (!playerOptions(type).includes(players)) return bad('Invalid number of players.');

  // Price comes from the server's own table, never from the browser.
  const rupees = getPriceRupees(type, minutes, players);
  if (!rupees) return bad('Invalid number of players.');

  // Validate the start time: in the future, on the 30-min grid, inside opening hours and booking window.
  const startAt = new Date(body.start);
  if (isNaN(startAt)) return bad('Pick a time slot.');
  if (startAt.getTime() < Date.now()) return bad('That time has already passed. Please pick another slot.');
  const dateStr = istDateString(startAt);
  const open = istMoment(dateStr, HOURS.open);
  const close = istMoment(dateStr, HOURS.close);
  const endAt = new Date(startAt.getTime() + minutes * 60_000);
  const today = istDateString();
  const onGrid = (startAt.getTime() - open.getTime()) % (SLOT_STEP_MIN * 60_000) === 0;
  if (!onGrid || startAt < open || endAt > close || dateStr > addDays(today, BOOK_AHEAD_DAYS - 1)) {
    return bad('That time is outside our booking hours.');
  }

  try {
    await releaseExpiredHolds();

    // If the customer closed the payment window and is trying again, drop their own earlier
    // unpaid hold on this same time so it does not block them.
    await run(
      `UPDATE bookings SET status = 'expired'
       WHERE (user_id = ? OR customer_phone = ?) AND status = 'pending' AND start_at = ?`,
      [user.id, phone, startAt.toISOString()]
    );

    // Stop one person from holding every slot: max 2 unpaid holds per account (or phone number).
    const [{ n: openHolds }] = await query(
      `SELECT COUNT(*) AS n FROM bookings WHERE (user_id = ? OR customer_phone = ?) AND status = 'pending'`,
      [user.id, phone]
    );
    if (openHolds >= 2) {
      return bad('You already have bookings waiting for payment. Please finish or wait 10 minutes.', 429);
    }

    const consoles = await eligibleConsoles(type, players);
    if (!consoles.length) return bad('No console can take that many players.');

    // Try each fitting console (smallest first) until one is free. The database settles any race.
    const id = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const holdUntil = new Date(Date.now() + HOLD_MINUTES * 60_000).toISOString();
    let assigned = null;
    for (const c of consoles) {
      try {
        await run(
          `INSERT INTO bookings (id, user_id, console_id, customer_name, customer_phone, players, minutes,
             start_at, end_at, amount_paise, status, source, payment_method, agreed_terms_at, hold_expires_at)
           VALUES (?,?,?,?,?,?,?,?,?,?, 'pending','online','online', ?, ?)`,
          [id, user.id, c.id, name, phone, players, minutes, startAt.toISOString(), endAt.toISOString(),
            rupees * 100, nowIso, holdUntil]
        );
        assigned = c;
        break;
      } catch (e) {
        if (!isSlotTaken(e)) throw e; // SLOT_TAKEN = overlap, try the next console
      }
    }
    if (!assigned) return bad('Sorry, that slot was just taken. Please choose another time.', 409);

    // Demo mode: no real payment. The browser shows a fake payment window.
    if (isDemoMode()) {
      await run(`UPDATE bookings SET razorpay_order_id = ? WHERE id = ?`, [`demo_${id}`, id]);
      return NextResponse.json({ demo: true, bookingId: id, amount: rupees * 100, holdMinutes: HOLD_MINUTES });
    }

    let order;
    try {
      order = await getRazorpay().orders.create({
        amount: rupees * 100,
        currency: 'INR',
        receipt: id.slice(0, 40),
        notes: { booking_id: id },
      });
    } catch (e) {
      await run(`UPDATE bookings SET status = 'expired' WHERE id = ?`, [id]);
      console.error('razorpay order', e);
      return bad('Payment system is not reachable right now. Please try again.', 502);
    }

    await run(`UPDATE bookings SET razorpay_order_id = ? WHERE id = ?`, [order.id, id]);

    return NextResponse.json({
      orderId: order.id,
      amount: order.amount,
      keyId: process.env.RAZORPAY_KEY_ID, // the public key id is safe to send to the browser
      bookingId: id,
      holdMinutes: HOLD_MINUTES,
    });
  } catch (e) {
    console.error('create-order', e);
    return bad('Something went wrong. Please try again.', 500);
  }
}
