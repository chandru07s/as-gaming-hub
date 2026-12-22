import { NextResponse } from 'next/server';
import { currentUser, startUserSession } from '@/lib/session';
import { findUserById, checkPassword, setPassword } from '@/lib/accounts';
import { hit } from '@/lib/ratelimit';
import { passwordProblem } from '@/lib/validate';

const bad = (error, status = 400) => NextResponse.json({ error }, { status });

// POST { current, next }
export async function POST(req) {
  const user = await currentUser();
  if (!user) return bad('Please log in.', 401);
  if (!hit(`pw:${user.id}`, 10, 15 * 60_000).ok) return bad('Too many attempts. Please wait a few minutes.', 429);
  let b;
  try { b = await req.json(); } catch { return bad('Invalid request'); }
  const problem = passwordProblem(b.next);
  if (problem) return bad(problem);
  const row = await findUserById(user.id);
  if (typeof b.current !== 'string' || !(await checkPassword(b.current, row.pass_hash))) {
    return bad('Your current password is wrong.', 401);
  }
  await setPassword(user.id, b.next);
  await startUserSession(user.id); // the old login cookie stops working, so issue a fresh one for this device
  return NextResponse.json({ ok: true });
}
