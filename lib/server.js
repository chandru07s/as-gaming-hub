import Razorpay from 'razorpay';
import { query, run, isSlotTaken, nowIso } from './db.js';
import { HOURS } from './config.js';
import { istDateString, istMoment, fmtTime } from './time.js';

// Server-only. Never import this file from a client component.
let _razorpay;
export function getRazorpay() {
  if (!_razorpay) {
    _razorpay = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET,
    });
  }
  return _razorpay;
}

// A booking row together with its console's name, type and controller count.
export const BOOKING_SELECT = `SELECT b.*, c.name AS console_name, c.type AS console_type,
  c.controllers AS console_controllers FROM bookings b JOIN consoles c ON c.id = b.console_id`;

export async function getBooking(id) {
  return (await query(`${BOOKING_SELECT} WHERE b.id = ?`, [id]))[0] ?? null;
}

/**
 * Consoles of this type with enough controllers for the group.
 * Smallest first, so a 2-player group gets the 2-controller console and the
 * 5-controller one stays free for bigger groups.
 */
export async function eligibleConsoles(type, players) {
  return query(
    `SELECT * FROM consoles WHERE active = 1 AND type = ? AND controllers >= ? ORDER BY controllers ASC, id ASC`,
    [type, players]
  );
}

// Release slots whose payment window ran out, so others can book them.
export async function releaseExpiredHolds() {
  await run(`UPDATE bookings SET status = 'expired' WHERE status = 'pending' AND hold_expires_at < ?`, [nowIso()]);
}

// Shared by verify-payment, the webhook and the demo payment. Safe to call more than once.
export async function confirmBooking(orderId, paymentId) {
  let booking;
  try {
    booking = (await query(`SELECT * FROM bookings WHERE razorpay_order_id = ?`, [orderId]))[0];
  } catch (e) {
    console.error('confirmBooking read', e);
    return { ok: false, reason: 'db_error' };
  }
  if (!booking) return { ok: false, reason: 'not_found' };
  if (booking.status === 'confirmed' || booking.status === 'checked_in') {
    return { ok: true, booking };
  }

  // Normal case: still pending. Late case: hold expired but the payment still came through.
  // Try to confirm either way. The database refuses it if someone else has taken the slot.
  try {
    const r = await run(
      `UPDATE bookings SET status = 'confirmed', razorpay_payment_id = ?
       WHERE id = ? AND status IN ('pending','expired')`,
      [paymentId, booking.id]
    );
    const now = await getBooking(booking.id);
    if (r.rowsAffected > 0 || (now && ['confirmed', 'checked_in'].includes(now.status))) {
      return { ok: true, booking: now };
    }
    return { ok: false, reason: now?.status ?? 'unknown' };
  } catch (e) {
    if (isSlotTaken(e)) {
      // Slot taken by someone else in the meantime. Money was received, so flag it for refund.
      try {
        await run(`UPDATE bookings SET status = 'needs_refund', razorpay_payment_id = ? WHERE id = ?`, [paymentId, booking.id]);
      } catch (e2) { console.error('flag refund', e2); }
      return { ok: false, reason: 'slot_taken_refund_needed' };
    }
    console.error('confirmBooking', e);
    return { ok: false, reason: 'db_error' };
  }
}

const hourLabel = (h) => `${h % 12 || 12}:00 ${h < 12 ? 'AM' : 'PM'}`;
const hourShort = (h) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`;

/**
 * What the public "live floor" on the booking page shows: for each console, is it in use right now, how far
 * through its session it is, when it becomes free (back-to-back bookings are chained) and when the next booking
 * today starts. Only times and counts, never customer details.
 */
export async function getLiveStatus(now = new Date()) {
  const today = istDateString(now);
  const open = now >= istMoment(today, HOURS.open) && now < istMoment(today, HOURS.close);
  const opensLabel = now < istMoment(today, HOURS.open) ? hourLabel(HOURS.open) : `tomorrow ${hourLabel(HOURS.open)}`;
  const consoles = await query(`SELECT id, name, type, controllers FROM consoles WHERE active = 1 ORDER BY type DESC, id ASC`);
  const rows = await query(
    `SELECT console_id, start_at, end_at FROM bookings
     WHERE status IN ('confirmed','checked_in') AND end_at > ? ORDER BY start_at ASC`,
    [now.toISOString()]
  );
  const nowMs = now.getTime();
  const list = consoles.map((c) => {
    const mine = rows.filter((r) => r.console_id === c.id);
    let t = nowMs;
    let chainStart = null;
    for (const r of mine) {
      if (Date.parse(r.start_at) <= t) { if (chainStart === null) chainStart = Date.parse(r.start_at); t = Math.max(t, Date.parse(r.end_at)); }
    }
    const busy = open && chainStart !== null;
    const next = mine.find((r) => Date.parse(r.start_at) > t);
    const nextToday = next && istDateString(new Date(next.start_at)) === today;
    return {
      name: c.name, type: c.type, controllers: c.controllers, busy,
      freeAt: busy ? fmtTime(new Date(t)) : null,
      pct: busy ? Math.min(100, Math.max(0, Math.round(((nowMs - chainStart) / (t - chainStart)) * 100))) : 0,
      nextAt: open && !busy && nextToday ? fmtTime(next.start_at) : null,
    };
  });
  return {
    open, opensLabel, freeCount: open ? list.filter((c) => !c.busy).length : 0, total: list.length,
    hoursLabel: `${hourShort(HOURS.open)} – ${hourShort(HOURS.close)}`, asOf: fmtTime(now), consoles: list,
  };
}
