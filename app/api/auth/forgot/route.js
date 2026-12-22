import { NextResponse } from 'next/server';
import { findUserByEmail, createResetToken } from '@/lib/accounts';
import { accountsConfigured } from '@/lib/session';
import { mailConfigured, sendMail, siteOrigin } from '@/lib/mail';
import { isDemoMode } from '@/lib/mode';
import { hit, clientIp } from '@/lib/ratelimit';
import { cleanEmail, isEmail } from '@/lib/validate';
import { SHOP } from '@/lib/config';

const bad = (error, status = 400) => NextResponse.json({ error }, { status });

// POST { email }. The answer is the same whether or not the email has an account.
export async function POST(req) {
  if (!accountsConfigured()) return bad('Accounts are not set up on this site yet. Please call the shop.', 503);
  let b;
  try { b = await req.json(); } catch { return bad('Invalid request'); }
  const email = cleanEmail(b.email);
  if (!isEmail(email)) return bad('Enter a valid email address.');

  if (!hit(`forgot:${email}`, 3, 3_600_000).ok || !hit(`forgotip:${clientIp(req)}`, 20, 3_600_000).ok) {
    return bad('Too many requests. Please try again in an hour, or ask the shop to reset your password.', 429);
  }

  const user = await findUserByEmail(email);
  let link = null;
  if (user && !user.blocked) {
    link = `${siteOrigin(req)}/reset/${await createResetToken(user.id)}`;
  }

  if (mailConfigured()) {
    if (link) {
      try {
        await sendMail({
          to: email,
          subject: `Reset your ${SHOP.name} password`,
          text:
            `Hi ${user.name},\n\nUse this link to choose a new password. It works once and expires in 30 minutes:\n\n${link}\n\n` +
            `If you did not ask for this, you can ignore this email. Your password stays the same.\n\n${SHOP.name}`,
        });
      } catch (e) {
        console.error('reset email', e);
      }
    }
    return NextResponse.json({ ok: true, sent: true });
  }

  // No email service yet.
  if (isDemoMode()) {
    // Demo only: show the link on screen so the flow can be tried without email.
    return NextResponse.json({ ok: true, sent: false, demoLink: link });
  }
  return NextResponse.json({ ok: true, sent: false });
}
