import crypto from 'crypto';
import { cookies } from 'next/headers';
import { isDemoMode, DEMO_ADMIN_PASSWORD } from './mode.js';

// Simple shared-password login for the owner/staff dashboard.
// The cookie is HttpOnly, signed with ADMIN_SESSION_SECRET, and expires after 12 hours.
// In demo mode (no real Razorpay keys) built-in defaults are used so nothing needs setting up.
const COOKIE = 'as_admin';
const MAX_AGE_S = 60 * 60 * 12;

const password = () => process.env.ADMIN_PASSWORD || (isDemoMode() ? DEMO_ADMIN_PASSWORD : '');
const secret = () => process.env.ADMIN_SESSION_SECRET || (isDemoMode() ? 'demo-session-secret-not-for-real-use' : '');

function sign(value) {
  return crypto.createHmac('sha256', secret()).update(value).digest('hex');
}

const configured = () => Boolean(password() && secret());

export function checkPassword(input) {
  if (!configured() || typeof input !== 'string') return false;
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(password()).digest();
  return crypto.timingSafeEqual(a, b);
}

export async function startSession() {
  const exp = String(Date.now() + MAX_AGE_S * 1000);
  const jar = await cookies();
  jar.set(COOKIE, `${exp}.${sign(exp)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production' && !isDemoMode(),
    sameSite: 'lax',
    path: '/',
    maxAge: MAX_AGE_S,
  });
}

export async function endSession() {
  const jar = await cookies();
  jar.delete(COOKIE);
}

export async function isAdmin() {
  if (!configured()) return false;
  const jar = await cookies();
  const raw = jar.get(COOKIE)?.value;
  if (!raw) return false;
  const [exp, sig] = raw.split('.');
  if (!exp || !sig) return false;
  const expected = sign(exp);
  if (sig.length !== expected.length) return false;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return false;
  return Number(exp) > Date.now();
}
