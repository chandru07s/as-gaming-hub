import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { confirmBooking } from '@/lib/server';

// Razorpay calls this from its own servers. It is the backup for when the customer
// closes the browser or loses network right after paying.
// Razorpay Dashboard > Settings > Webhooks > URL: https://<your-domain>/api/razorpay-webhook
// Active events: payment.captured   (use the same secret as RAZORPAY_WEBHOOK_SECRET)
export async function POST(req) {
  const rawBody = await req.text(); // the signature is computed over the raw body
  const signature = req.headers.get('x-razorpay-signature') || '';

  const expected = crypto
    .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET || '')
    .update(rawBody)
    .digest('hex');

  if (
    !process.env.RAZORPAY_WEBHOOK_SECRET ||
    signature.length !== expected.length ||
    !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature))
  ) {
    return NextResponse.json({ error: 'bad signature' }, { status: 400 });
  }

  let event;
  try { event = JSON.parse(rawBody); } catch { return NextResponse.json({ error: 'bad body' }, { status: 400 }); }

  if (event.event === 'payment.captured') {
    const payment = event.payload?.payment?.entity;
    if (payment?.order_id && payment?.id) {
      const result = await confirmBooking(payment.order_id, payment.id);
      // On a temporary database problem answer 500 so Razorpay retries later.
      if (!result.ok && result.reason === 'db_error') {
        return NextResponse.json({ error: 'retry' }, { status: 500 });
      }
    }
  }

  return NextResponse.json({ received: true });
}
