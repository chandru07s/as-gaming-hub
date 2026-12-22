import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { run, query } from '@/lib/db';
import { setPassword } from '@/lib/accounts';

// Easy to read out loud: no 0/O, 1/l/I.
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const tempPassword = () =>
  Array.from(crypto.randomBytes(10), (b) => ALPHABET[b % ALPHABET.length]).join('');

// POST { id, action: 'block' | 'unblock' | 'resetpw' }
export async function POST(req) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Not allowed' }, { status: 401 });
  let b;
  try { b = await req.json(); } catch { return NextResponse.json({ error: 'Invalid request' }, { status: 400 }); }

  const user = (await query(`SELECT id FROM users WHERE id = ?`, [String(b.id || '')]))[0];
  if (!user) return NextResponse.json({ error: 'Customer not found' }, { status: 404 });

  if (b.action === 'block' || b.action === 'unblock') {
    await run(`UPDATE users SET blocked = ? WHERE id = ?`, [b.action === 'block' ? 1 : 0, user.id]);
    return NextResponse.json({ ok: true, blocked: b.action === 'block' });
  }
  if (b.action === 'resetpw') {
    const temp = tempPassword();
    await setPassword(user.id, temp); // also logs the customer out everywhere
    return NextResponse.json({ ok: true, tempPassword: temp });
  }
  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}
