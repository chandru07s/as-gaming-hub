import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/session';
import { updateProfile } from '@/lib/accounts';
import { cleanName, isName, cleanPhone, isPhone } from '@/lib/validate';

const bad = (error, status = 400) => NextResponse.json({ error }, { status });

// POST { name, phone }
export async function POST(req) {
  const user = await currentUser();
  if (!user) return bad('Please log in.', 401);
  let b;
  try { b = await req.json(); } catch { return bad('Invalid request'); }
  const name = cleanName(b.name);
  const phone = cleanPhone(b.phone);
  if (!isName(name)) return bad('Please enter your name.');
  if (!isPhone(phone)) return bad('Enter a valid 10-digit mobile number.');
  await updateProfile(user.id, { name, phone });
  return NextResponse.json({ ok: true });
}
