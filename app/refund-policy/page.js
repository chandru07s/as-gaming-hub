import { SHOP, CANCEL_BEFORE_HOURS, LATE_GRACE_MIN } from '@/lib/config';

export const metadata = { title: `Refund & Cancellation Policy | ${SHOP.name}` };

export default function RefundPolicy() {
  return (
    <div className="container">
      <article className="card legal">
        <h1>Refund &amp; Cancellation Policy</h1>

        <h2>No refund for unused time</h2>
        <p>
          Slots are prepaid. If you book a plan and play for less time than you booked, <b>no refund is given for the
          unused time</b>.
        </p>

        <h2>Cancelling before your slot</h2>
        <ul>
          <li>Cancel at least <b>{CANCEL_BEFORE_HOURS} hours</b> before your slot starts: you get a <b>full refund</b>.</li>
          <li>Cancel less than {CANCEL_BEFORE_HOURS} hours before the start, or do not turn up: no refund.</li>
          <li>If you are more than {LATE_GRACE_MIN} minutes late, the slot may be given to someone else with no refund.</li>
          <li>To cancel, call {SHOP.phone} or message us on WhatsApp with your booking ID.</li>
        </ul>

        <h2>When we will always refund you in full</h2>
        <ul>
          <li>We cancel your booking (for example a console fault or power cut) and cannot offer another time you accept.</li>
          <li>Your payment went through but your slot could not be confirmed (for example it was given to someone else).</li>
          <li>You were charged twice for the same booking.</li>
        </ul>

        <h2>How refunds are paid</h2>
        <p>
          Refunds go back to the same UPI account, card or bank account you paid with. They normally reach you within
          5–7 working days after we approve them.
        </p>

        <h2>Questions</h2>
        <p>{SHOP.name}, {SHOP.address}. Phone {SHOP.phone}{SHOP.email ? `, ${SHOP.email}` : ''}.</p>
      </article>
    </div>
  );
}
