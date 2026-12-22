import { SHOP, HOURS } from '@/lib/config';

export const metadata = { title: `Contact Us | ${SHOP.name}` };

export default function Contact() {
  return (
    <div className="container">
      <article className="card legal">
        <h1>Contact Us</h1>
        <p className="muted">{SHOP.name}</p>

        <dl className="kv">
          <dt>Phone</dt><dd><a href={`tel:${SHOP.phone.replace(/\s/g, '')}`}>{SHOP.phone}</a></dd>
          <dt>WhatsApp</dt><dd><a href={`https://wa.me/${SHOP.whatsapp}`} target="_blank" rel="noreferrer">Message us</a></dd>
          {SHOP.email && (<><dt>Email</dt><dd><a href={`mailto:${SHOP.email}`}>{SHOP.email}</a></dd></>)}
          <dt>Address</dt><dd>{SHOP.address}</dd>
          <dt>Open</dt><dd>Every day, {HOURS.open}:00 to {HOURS.close}:00</dd>
        </dl>

        <p>For booking changes or refunds, please keep your booking ID ready.</p>
      </article>
    </div>
  );
}
