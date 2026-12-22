import { SHOP } from '@/lib/config';

export const metadata = { title: `Privacy Policy | ${SHOP.name}` };

export default function Privacy() {
  return (
    <div className="container">
      <article className="card legal">
        <h1>Privacy Policy</h1>
        <p className="muted">How {SHOP.name} handles your information.</p>

        <h2>What we collect</h2>
        <ul>
          <li>Your name, email address and mobile number, when you create an account, so we can identify your booking and contact you about it.</li>
          <li>Your password, which we never store as plain text. Only a scrambled (hashed) version is kept, so nobody, including us, can read it.</li>
          <li>Booking details: console, date, time, number of players and amount paid.</li>
        </ul>

        <h2>Payments</h2>
        <p>
          Payments are handled by Razorpay. Your card, UPI and bank details are entered on Razorpay&apos;s secure page and are
          never seen or stored by us. We only receive confirmation that a payment succeeded.
        </p>

        <h2>How we use it</h2>
        <ul>
          <li>To run your booking, confirm your slot and handle refunds or changes.</li>
          <li>To keep our shop records and accounts.</li>
        </ul>
        <p>We do not sell your information and we do not send marketing messages without asking you first.</p>

        <h2>Who can see it</h2>
        <p>
          Only our staff, and the service providers we use to run this website (hosting, database and payments). We share
          information with authorities only where the law requires it.
        </p>

        <h2>Your choices</h2>
        <p>
          You can ask us to correct or delete your booking details by contacting us. We may keep payment records for as
          long as the law requires for accounts and tax.
        </p>

        <h2>Contact</h2>
        <p>{SHOP.phone}{SHOP.email ? ` · ${SHOP.email}` : ''}<br />{SHOP.address}</p>
      </article>
    </div>
  );
}
