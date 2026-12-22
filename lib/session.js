import { cookies } from 'next/headers';
import { isDemoMode } from './mode.js';
import { makeToken, userFromToken, findUserById } from './accounts.js';

// Customer login cookie. HttpOnly, signed, lasts 30 days. Server-only.
const COOKIE = 'as_user';
const MAX_AGE_S = 60 * 60 * 24 * 30;

const secret = () =>
  process.env.USER_SESSION_SECRET ||
  process.env.ADMIN_SESSION_SECRET ||
  (isDemoMode() ? 'demo-user-session-secret-not-for-real-use' : '');

/** False only on a live site where no session secret has been set yet. */
export const accountsConfigured = () => Boolean(secret());

export async function startUserSession(userId) {
  const row = await findUserById(userId);
  const jar = await cookies();
  jar.set(COOKIE, makeToken(row, secret(), MAX_AGE_S * 1000), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production' && !isDemoMode(),
    sameSite: 'lax',
    path: '/',
    maxAge: MAX_AGE_S,
  });
}

export async function endUserSession() {
  const jar = await cookies();
  jar.delete(COOKIE);
}

/** The logged-in customer { id, email, name, phone }, or null. Never throws. */
export async function currentUser() {
  try {
    const raw = (await cookies()).get(COOKIE)?.value;
    if (!raw || !secret()) return null;
    return await userFromToken(raw, secret());
  } catch {
    return null;
  }
}
