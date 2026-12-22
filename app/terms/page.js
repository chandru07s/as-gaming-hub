import { SHOP, HOURS, LATE_GRACE_MIN } from '@/lib/config';

export const metadata = { title: `Terms & Conditions | ${SHOP.name}` };

export default function Terms() {
  return (
    <div className="container">
      <article className="card legal">
        <h1>Terms &amp; Conditions</h1>
        <p className="muted">{SHOP.name}, {SHOP.address}</p>

        <h2>1. Booking</h2>
        <ul>
          <li>Slots are booked and paid for in advance on this website, or at the counter before play starts.</li>
          <li>Prices depend on the console (PS2 or PS4), the number of players and the time booked. The price shown at checkout is the price you pay.</li>
          <li>We are open {HOURS.open}:00 to {HOURS.close}:00 (Indian time). A booking must finish before closing time.</li>
          <li>When you start a payment, we hold your slot for a short time. If payment is not completed, the slot is released.</li>
        </ul>

        <h2>2. Payment</h2>
        <ul>
          <li>Online payments (UPI, cards, netbanking) are processed by Razorpay. We never see or store your card or UPI details.</li>
          <li>A booking is confirmed only after the payment succeeds and you see the confirmation page with a booking ID.</li>
        </ul>

        <h2>3. Unused time</h2>
        <ul>
          <li>You pay for the slot you book. <b>If you play for less time than you booked, the unused time is not refunded and the price of a shorter plan is not charged instead.</b></li>
          <li>If you want to play longer, you can extend your session at the counter at the standard 30-minute rate, subject to the console being free.</li>
        </ul>

        <h2>4. Arriving late</h2>
        <ul>
          <li>Your session starts and ends at the booked time even if you arrive late.</li>
          <li>If your group is more than {LATE_GRACE_MIN} minutes late, we may give the console to another customer. No refund is given for missed time.</li>
        </ul>

        <h2>5. Cancellations and refunds</h2>
        <p>See our <a href="/refund-policy">Refund &amp; Cancellation Policy</a>.</p>

        <h2>6. Behaviour and equipment</h2>
        <ul>
          <li>Please handle controllers, consoles and furniture with care. You may be asked to pay for damage you cause.</li>
          <li>We may end a session without refund for fighting, abusive behaviour or damage to equipment.</li>
        </ul>

        <h2>7. Changes</h2>
        <p>We may update prices, timings and these terms. The terms shown when you book are the ones that apply to your booking.</p>

        <h2>8. Contact</h2>
        <p>{SHOP.phone}{SHOP.email ? ` · ${SHOP.email}` : ''}</p>
      </article>
    </div>
  );
}
