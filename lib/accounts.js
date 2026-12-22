import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { query, run, nowIso } from './db.js';

// Customer accounts. Server-only. No Next.js imports here, so the tests can load this file directly.
const scrypt = promisify(crypto.scrypt);
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

// ---------- passwords ----------
// Stored as  s1$<salt>$<scrypt hash>. The real password is never saved anywhere.
export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `s1$${salt.toString('hex')}$${key.toString('hex')}`;
}

export async function checkPassword(password, stored) {
  const [v, saltHex, keyHex] = String(stored).split('$');
  if (v !== 's1' || !saltHex || !keyHex) return false;
  const key = await scrypt(password, Buffer.from(saltHex, 'hex'), 64);
  const want = Buffer.from(keyHex, 'hex');
  return want.length === key.length && crypto.timingSafeEqual(want, key);
}

// Run a hash even when the email is unknown, so a wrong email and a wrong password take the same time.
let dummyHash;
async function burnTime(password) {
  dummyHash ||= await hashPassword('not-a-real-password');
  await checkPassword(password, dummyHash);
}

// ---------- users ----------
const publicUser = (u) => ({ id: u.id, email: u.email, name: u.name, phone: u.phone });

export async function createUser({ email, name, phone, password }) {
  const id = crypto.randomUUID();
  const passHash = await hashPassword(password);
  try {
    await run(`INSERT INTO users (id, email, name, phone, pass_hash) VALUES (?,?,?,?,?)`, [id, email, name, phone, passHash]);
  } catch (e) {
    if (/UNIQUE/i.test(String(e?.message))) {
      const err = new Error('EMAIL_TAKEN');
      err.code = 'EMAIL_TAKEN';
      throw err;
    }
    throw e;
  }
  return { id, email, name, phone };
}

export const findUserByEmail = async (email) =>
  (await query(`SELECT * FROM users WHERE email = ?`, [email]))[0] ?? null;
export const findUserById = async (id) =>
  (await query(`SELECT * FROM users WHERE id = ?`, [id]))[0] ?? null;

/** -> { user } on success, or { error: 'bad' | 'blocked' } */
export async function authenticate(email, password) {
  const u = await findUserByEmail(email);
  if (!u) {
    await burnTime(password);
    return { error: 'bad' };
  }
  if (!(await checkPassword(password, u.pass_hash))) return { error: 'bad' };
  if (u.blocked) return { error: 'blocked' };
  await run(`UPDATE users SET last_login_at = ? WHERE id = ?`, [nowIso(), u.id]);
  return { user: publicUser(u) };
}

export async function setPassword(userId, password) {
  await run(`UPDATE users SET pass_hash = ? WHERE id = ?`, [await hashPassword(password), userId]);
}

export async function updateProfile(userId, { name, phone }) {
  await run(`UPDATE users SET name = ?, phone = ? WHERE id = ?`, [name, phone, userId]);
}

// ---------- login cookie token ----------
// token = <user id>.<expiry ms>.<password fingerprint>.<signature>
// The fingerprint changes whenever the password changes, so changing it logs out every other device.
const fingerprint = (u) => sha256(u.pass_hash).slice(0, 12);
const sign = (payload, secret) =>
  crypto.createHmac('sha256', secret).update(`user:${payload}`).digest('hex');

export function makeToken(userRow, secret, maxAgeMs, now = Date.now()) {
  const payload = `${userRow.id}.${now + maxAgeMs}.${fingerprint(userRow)}`;
  return `${payload}.${sign(payload, secret)}`;
}

/** Returns the user for a valid, unexpired token whose password has not changed, else null. */
export async function userFromToken(token, secret, now = Date.now()) {
  const parts = String(token || '').split('.');
  if (parts.length !== 4) return null;
  const [id, exp, fp, sig] = parts;
  const expected = sign(`${id}.${exp}.${fp}`, secret);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  if (!(Number(exp) > now)) return null;
  const u = await findUserById(id);
  if (!u || u.blocked || fingerprint(u) !== fp) return null;
  return publicUser(u);
}

// ---------- forgot password ----------
const RESET_MINUTES = 30;

/** Makes a one-time token for a reset link. Only its hash is stored. Replaces any earlier link. */
export async function createResetToken(userId) {
  const raw = crypto.randomBytes(32).toString('hex');
  await run(`DELETE FROM password_resets WHERE user_id = ?`, [userId]);
  await run(`INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (?,?,?)`,
    [sha256(raw), userId, new Date(Date.now() + RESET_MINUTES * 60_000).toISOString()]);
  return raw;
}

/** Uses the link token once. Returns true if the password was changed. */
export async function resetPasswordWithToken(raw, newPassword) {
  const h = sha256(String(raw || ''));
  const row = (await query(
    `SELECT * FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?`, [h, nowIso()]
  ))[0];
  if (!row) return false;
  const claimed = await run(`UPDATE password_resets SET used_at = ? WHERE token_hash = ? AND used_at IS NULL`, [nowIso(), h]);
  if (!claimed.rowsAffected) return false; // someone else used it first
  await setPassword(row.user_id, newPassword);
  return true;
}
