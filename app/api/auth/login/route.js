import { NextResponse } from 'next/server';
import { authenticate } from '@/lib/accounts';
import { startUserSession, accountsConfigured } from '@/lib/session';
import { hit, forget, clientIp } from '@/lib/ratelimit';
import { cleanEmail } from '@/lib/validate';

const bad = (error, status = 400) => NextResponse.json({ error }, { status });

// POST { email, password }
export async function POST(req) {
  if (!accountsConfigured()) return bad('Accounts are not set up on this site yet. Please call the shop.', 503);
  let b;
  try { b = await req.json(); } catch { return bad('Invalid request'); }
  const email = cleanEmail(b.email);
  const password = typeof b.password === 'string' ? b.password : '';

  // Slow down guessing: per email and per address.
  const byEmail = hit(`login:${email}`, 8, 15 * 60_000);
  const byIp = hit(`loginip:${clientIp(req)}`, 60, 15 * 60_000);
  if (!byEmail.ok || !byIp.ok) {
    return bad(`Too many attempts. Please wait ${Math.ceil(Math.max(byEmail.retryAfterS, byIp.retryAfterS) / 60)} minutes and try again.`, 429);
  }

  try {
    const r = await authenticate(email, password);
    if (r.error === 'blocked') return bad('This account has been blocked. Please contact the shop.', 403);
    if (r.error) return bad('Email or password is wrong.', 401);
    forget(`login:${email}`);
    await startUserSession(r.user.id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('login', e);
    return bad('Something went wrong. Please try again.', 500);
  }
}
