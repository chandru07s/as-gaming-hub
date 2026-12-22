import { NextResponse } from 'next/server';
import { endUserSession } from '@/lib/session';

export async function POST() {
  await endUserSession();
  return NextResponse.json({ ok: true });
}
