import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { confirmBooking } from '@/lib/server';

// Called by the browser right after checkout succeeds.
// POST { razorpay_order_id, razorpay_payment_id, razorpay_signature }
export async function POST(req) {
  let body;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Invalid request' }, { status: 400 }); }
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = body;

  if (![razorpay_order_id, razorpay_payment_id, razorpay_signature].every((v) => typeof v === 'string')) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }

  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret) return NextResponse.json({ error: 'Payment verification failed' }, { status: 400 });

  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest('hex');

  const valid =
    razorpay_signature.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(razorpay_signature));

  if (!valid) return NextResponse.json({ error: 'Payment verification failed' }, { status: 400 });

  const result = await confirmBooking(razorpay_order_id, razorpay_payment_id);
  if (!result.ok) {
    if (result.reason === 'db_error') {
      return NextResponse.json(
        { error: 'Payment received. We are confirming your slot, please check your booking in a minute or call the shop.' },
        { status: 500 }
      );
    }
    return NextResponse.json(
      { error: 'Payment received but the slot is no longer free. The shop will refund you in full.' },
      { status: 409 }
    );
  }
  return NextResponse.json({ bookingId: result.booking.id });
}
