import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { run, isSlotTaken } from '@/lib/db';
import { getBooking, getRazorpay } from '@/lib/server';
import { isDemoMode } from '@/lib/mode';
import { getExtendRupees } from '@/lib/pricing';
import { EXTEND_STEP_MIN } from '@/lib/config';

const fail = (error, status = 400) => NextResponse.json({ error }, { status });

// POST { id, action }  action = checkin | extend | noshow | cancel | refund | markrefunded
export async function POST(req) {
  if (!(await isAdmin())) return fail('Not logged in', 401);

  let b = {};
  try { b = await req.json(); } catch {}
  const { id, action } = b;
  if (typeof id !== 'string') return fail('Invalid request');

  let bk;
  try { bk = await getBooking(id); } catch { return fail('Database error', 500); }
  if (!bk) return fail('Booking not found', 404);

  // Change a booking only if it is currently in one of the allowed states.
  const update = async (patch, onlyFrom) => {
    try {
      const keys = Object.keys(patch); // keys are fixed in this file, never user input
      const r = await run(
        `UPDATE bookings SET ${keys.map((k) => `${k} = ?`).join(', ')}
         WHERE id = ? AND status IN (${onlyFrom.map(() => '?').join(',')})`,
        [...keys.map((k) => patch[k]), id, ...onlyFrom]
      );
      if (r.rowsAffected === 0) return fail('This booking just changed. Refresh and try again.', 409);
      return { ok: true, booking: await getBooking(id) };
    } catch (e) {
      if (isSlotTaken(e)) return fail('The next booking on this console starts right after. Cannot extend.', 409);
      console.error('admin action', e);
      return fail('Database error', 500);
    }
  };
  const reply = (r, extra = {}) => (r.ok ? NextResponse.json({ booking: r.booking, ...extra }) : r);

  switch (action) {
    case 'checkin':
      return reply(await update({ status: 'checked_in', checked_in_at: new Date().toISOString() }, ['confirmed']));

    case 'extend': {
      if (!['confirmed', 'checked_in'].includes(bk.status)) return fail('Only active bookings can be extended');
      const rupees = getExtendRupees(bk.console_type, bk.players);
      if (!rupees) return fail('No price for this booking');
      const r = await update({
        end_at: new Date(Date.parse(bk.end_at) + EXTEND_STEP_MIN * 60_000).toISOString(),
        minutes: bk.minutes + EXTEND_STEP_MIN,
        amount_paise: bk.amount_paise + rupees * 100,
        extension_paise: bk.extension_paise + rupees * 100,
      }, ['confirmed', 'checked_in']);
      return reply(r, { collectRupees: rupees });
    }

    case 'noshow': // customer never came: slot is released, no refund (revenue kept)
      return reply(await update({ status: 'no_show' }, ['confirmed']));

    case 'cancel': {
      // Online and already paid -> goes to the refund list. Counter booking -> simply cancelled.
      const paidOnline = bk.payment_method === 'online' && bk.razorpay_payment_id;
      return reply(await update({ status: paidOnline ? 'needs_refund' : 'cancelled' }, ['confirmed', 'pending']));
    }

    case 'refund': { // refunds the online part to the customer through Razorpay
      if (bk.status !== 'needs_refund' || !bk.razorpay_payment_id) return fail('Nothing to refund here');
      if (!isDemoMode() && !String(bk.razorpay_payment_id).startsWith('demo_')) {
        try {
          await getRazorpay().payments.refund(bk.razorpay_payment_id, {
            amount: bk.amount_paise - bk.extension_paise,
            speed: 'normal',
            notes: { booking_id: bk.id },
          });
        } catch (e) {
          console.error('razorpay refund', e);
          const msg = e?.error?.description || 'Razorpay refused the refund. Refund it from the Razorpay dashboard.';
          return fail(msg, 502);
        }
      } // a demo payment has no real money to send back
      return reply(await update({ status: 'refunded' }, ['needs_refund']));
    }

    case 'markrefunded': // owner already refunded it from the Razorpay dashboard
      return reply(await update({ status: 'refunded' }, ['needs_refund']));

    default:
      return fail('Unknown action');
  }
}
