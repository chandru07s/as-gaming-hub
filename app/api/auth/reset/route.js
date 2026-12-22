import { NextResponse } from 'next/server';
import { resetPasswordWithToken } from '@/lib/accounts';
import { hit, clientIp } from '@/lib/ratelimit';
import { passwordProblem } from '@/lib/validate';

const bad = (error, status = 400) => NextResponse.json({ error }, { status });

// POST { token, password }
export async function POST(req) {
  if (!hit(`reset:${clientIp(req)}`, 20, 3_600_000).ok) return bad('Too many attempts. Please try again later.', 429);
  let b;
  try { b = await req.json(); } catch { return bad('Invalid request'); }
  const pw = passwordProblem(b.password);
  if (pw) return bad(pw);
  const ok = await resetPasswordWithToken(b.token, b.password);
  if (!ok) return bad('This reset link is invalid or has expired. Please ask for a new one.', 400);
  return NextResponse.json({ ok: true });
}
