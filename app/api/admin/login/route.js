import { NextResponse } from 'next/server';
import { checkPassword, startSession, endSession } from '@/lib/auth';

export async function POST(req) {
  let body = {};
  try { body = await req.json(); } catch {}
  if (!checkPassword(body.password)) {
    await new Promise((r) => setTimeout(r, 1000)); // slow down password guessing
    return NextResponse.json({ error: 'Wrong password' }, { status: 401 });
  }
  await startSession();
  return NextResponse.json({ ok: true });
}

// DELETE = log out
export async function DELETE() {
  await endSession();
  return NextResponse.json({ ok: true });
}
