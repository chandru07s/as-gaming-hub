import Razorpay from 'razorpay';
import { query, run, isSlotTaken, nowIso } from './db.js';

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
