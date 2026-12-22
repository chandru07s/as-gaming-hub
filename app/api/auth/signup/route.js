import { NextResponse } from 'next/server';
import { createUser } from '@/lib/accounts';
import { startUserSession, accountsConfigured } from '@/lib/session';
import { hit, clientIp } from '@/lib/ratelimit';
import { cleanEmail, isEmail, cleanName, isName, cleanPhone, isPhone, passwordProblem } from '@/lib/validate';

const bad = (error, status = 400) => NextResponse.json({ error }, { status });

// POST { name, email, phone, password }  -> creates the account and logs the customer in
export async function POST(req) {
  if (!accountsConfigured()) return bad('Accounts are not set up on this site yet. Please call the shop.', 503);
  // Generous on purpose: the whole shop (and its Wi-Fi) shares one internet address.
  if (!hit(`signup:${clientIp(req)}`, 30, 3_600_000).ok) return bad('Too many sign-ups from here. Please try again later.', 429);

  let b;
  try { b = await req.json(); } catch { return bad('Invalid request'); }
  const name = cleanName(b.name);
  const email = cleanEmail(b.email);
  const phone = cleanPhone(b.phone);
  if (!isName(name)) return bad('Please enter your name.');
  if (!isEmail(email)) return bad('Enter a valid email address.');
  if (!isPhone(phone)) return bad('Enter a valid 10-digit mobile number.');
  const pw = passwordProblem(b.password);
  if (pw) return bad(pw);

  try {
    const user = await createUser({ email, name, phone, password: b.password });
    await startUserSession(user.id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e.code === 'EMAIL_TAKEN') return bad('An account with this email already exists. Try logging in.', 409);
    console.error('signup', e);
    return bad('Something went wrong. Please try again.', 500);
  }
}
