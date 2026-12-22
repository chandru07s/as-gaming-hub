import { SHOP } from './config.js';

// Sends plain-text email through Brevo's web API (free plan: 300 emails a day).
// It uses a web (HTTPS) call on purpose: Render's free plan blocks normal email ports (SMTP).
// Set BREVO_API_KEY and MAIL_FROM (an email address you verified inside Brevo) to turn it on.
export const mailConfigured = () => Boolean(process.env.BREVO_API_KEY && process.env.MAIL_FROM);

export async function sendMail({ to, subject, text }) {
  const r = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': process.env.BREVO_API_KEY,
      'content-type': 'application/json',
      accept: 'application/json',
    },
    body: JSON.stringify({
      sender: { name: SHOP.name, email: process.env.MAIL_FROM },
      to: [{ email: to }],
      subject,
      textContent: text,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!r.ok) throw new Error(`Email service answered ${r.status}`);
}

/** The public address of the site, for links inside emails. */
export function siteOrigin(req) {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, '');
  const h = req.headers;
  const host = h.get('x-forwarded-host') || h.get('host');
  const proto = h.get('x-forwarded-proto') || (host?.startsWith('localhost') ? 'http' : 'https');
  return `${proto}://${host}`;
}
