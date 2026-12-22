import { NextResponse } from 'next/server';
import { isDemoMode } from '@/lib/mode';
import { getBooking, confirmBooking } from '@/lib/server';

// Demo mode only: "pays" a booking without any money. Returns 404 whenever real
// Razorpay keys are configured, so it can never be used on the live shop.
export async function POST(req) {
  if (!isDemoMode()) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  let body = {};
  try { body = await req.json(); } catch {}
  const booking = typeof body.bookingId === 'string' ? await getBooking(body.bookingId) : null;
  if (!booking || !String(booking.razorpay_order_id || '').startsWith('demo_')) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const result = await confirmBooking(booking.razorpay_order_id, `demo_pay_${booking.id.slice(0, 8)}`);
  if (!result.ok) {
    return NextResponse.json({ error: 'This booking expired before payment. Please book again.' }, { status: 409 });
  }
  return NextResponse.json({ bookingId: booking.id });
}
