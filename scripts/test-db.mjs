// Tests the real database layer (SQLite via libSQL) on a throw-away file. Run: node scripts/test-db.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ashub-'));
process.env.DB_FILE = path.join(dir, 'test.db');
delete process.env.TURSO_DATABASE_URL;

const { query, run, isSlotTaken } = await import('../lib/db.js');
const { confirmBooking, getBooking, eligibleConsoles, getLiveStatus } = await import('../lib/server.js');
const acc = await import('../lib/accounts.js');

let n = 0;
const pass = (m) => { n += 1; console.log('PASS', m); };
const at = (h, m = 0) => new Date(`2026-12-25T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00+05:30`).toISOString();

const cons = Object.fromEntries((await query('SELECT * FROM consoles')).map((c) => [c.name, c]));
let seq = 0;
async function add(name, sh, sm, eh, em, { status = 'confirmed', players = 2, order = null } = {}) {
  const id = `b${++seq}`;
  await run(
    `INSERT INTO bookings (id, console_id, customer_name, customer_phone, players, minutes, start_at, end_at,
       amount_paise, status, razorpay_order_id) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    [id, cons[name].id, 'T', '9876543210', players, (eh * 60 + em) - (sh * 60 + sm), at(sh, sm), at(eh, em), 24900, status, order]
  );
  return id;
}
const failsWith = async (p) => { try { await p; return null; } catch (e) { return String(e.message); } };

// ---- consoles ----
const active = await query('SELECT name, type, controllers FROM consoles WHERE active = 1 ORDER BY id');
assert.deepEqual(active.map((c) => [c.name, c.type, c.controllers]),
  [['PS4 #1', 'PS4', 4], ['PS4 #2', 'PS4', 4], ['PS2 #1', 'PS2', 5], ['PS2 #2', 'PS2', 2]]);
pass('consoles are created from config: 2x PS4 (4 controllers), PS2 (5), PS2 (2)');

const names = async (type, p) => (await eligibleConsoles(type, p)).map((c) => c.name);
assert.deepEqual(await names('PS2', 1), ['PS2 #2', 'PS2 #1']);
assert.deepEqual(await names('PS2', 2), ['PS2 #2', 'PS2 #1']);
assert.deepEqual(await names('PS2', 3), ['PS2 #1']);
assert.deepEqual(await names('PS2', 5), ['PS2 #1']);
assert.deepEqual(await names('PS2', 6), []);
assert.deepEqual(await names('PS4', 4), ['PS4 #1', 'PS4 #2']);
assert.deepEqual(await names('PS4', 5), []);
pass('console choice follows controllers; the smallest fitting console is offered first');

// ---- double booking ----
await add('PS4 #1', 10, 0, 11, 0);
assert.match(await failsWith(add('PS4 #1', 10, 30, 11, 30, { status: 'pending' })), /SLOT_TAKEN/);
assert.match(await failsWith(add('PS4 #1', 9, 30, 10, 30)), /SLOT_TAKEN/);
assert.match(await failsWith(add('PS4 #1', 10, 0, 11, 0)), /SLOT_TAKEN/);
assert.match(await failsWith(add('PS4 #1', 10, 15, 10, 45)), /SLOT_TAKEN/);
pass('overlapping bookings on one console are refused by the database (start, end, identical, inside)');

await add('PS4 #1', 11, 0, 12, 0);
pass('back-to-back booking is allowed (ends 11:00, next starts 11:00)');
await add('PS4 #2', 10, 0, 11, 0);
await add('PS2 #1', 10, 0, 11, 0);
pass('same time on another console is allowed');

// ---- capacity ----
assert.match(await failsWith(add('PS4 #2', 13, 0, 14, 0, { players: 5 })), /TOO_MANY_PLAYERS/);
assert.match(await failsWith(add('PS2 #2', 13, 0, 14, 0, { players: 3 })), /TOO_MANY_PLAYERS/);
await add('PS2 #2', 13, 0, 14, 0, { players: 2 });
await add('PS2 #1', 13, 0, 14, 0, { players: 5 });
pass('players can never exceed the console controllers (2-controller PS2 refuses 3)');

// ---- releasing and re-confirming ----
const id1 = await add('PS4 #1', 14, 0, 15, 0);
await run(`UPDATE bookings SET status = 'no_show' WHERE id = ?`, [id1]);
await add('PS4 #1', 14, 0, 15, 0);
pass('a no-show releases the slot');

const e1 = await add('PS4 #2', 16, 0, 17, 0, { status: 'expired', order: 'order_e1' });
const r1 = await confirmBooking('order_e1', 'pay_1');
assert.equal(r1.ok, true);
assert.equal((await getBooking(e1)).status, 'confirmed');
pass('a late payment confirms a slot that is still free');

const again = await confirmBooking('order_e1', 'pay_1');
assert.equal(again.ok, true);
pass('confirming twice (browser + webhook) is harmless');

const e2 = await add('PS4 #2', 18, 0, 19, 0, { status: 'expired', order: 'order_e2' });
await add('PS4 #2', 18, 0, 19, 0, { status: 'confirmed' });
const r2 = await confirmBooking('order_e2', 'pay_2');
assert.equal(r2.ok, false);
assert.equal(r2.reason, 'slot_taken_refund_needed');
const b2 = await getBooking(e2);
assert.equal(b2.status, 'needs_refund');
assert.equal(b2.razorpay_payment_id, 'pay_2');
pass('late payment for a slot someone else took is flagged for refund, never double-booked');

assert.equal((await confirmBooking('order_nope', 'p')).reason, 'not_found');
pass('unknown order is reported as not found');

// ---- extension ----
const x = await add('PS4 #1', 18, 0, 19, 0, { status: 'checked_in' });
await add('PS4 #1', 19, 0, 20, 0);
assert.match(await failsWith(run(`UPDATE bookings SET end_at = ? WHERE id = ?`, [at(19, 30), x])), /SLOT_TAKEN/);
pass('extending into the next booking is refused');
const y = await add('PS4 #1', 21, 0, 21, 30, { status: 'checked_in' });
await run(`UPDATE bookings SET end_at = ?, minutes = 60 WHERE id = ?`, [at(22, 0), y]);
pass('extending into free time works');

// ---- plain data rules ----
assert.ok(await failsWith(run(`INSERT INTO bookings (id,console_id,players,minutes,start_at,end_at,amount_paise,status)
  VALUES ('z1',?,2,30,?,?,100,'bogus')`, [cons['PS4 #1'].id, at(5), at(6)])));
assert.ok(await failsWith(run(`INSERT INTO bookings (id,console_id,players,minutes,start_at,end_at,amount_paise)
  VALUES ('z2',?,2,30,?,?,100)`, [cons['PS4 #1'].id, at(6), at(5)])));
assert.ok(await failsWith(run(`INSERT INTO bookings (id,console_id,players,minutes,start_at,end_at,amount_paise)
  VALUES ('z3',?,2,20,?,?,100)`, [cons['PS4 #1'].id, at(5), at(6)])));
pass('bad status, end-before-start and odd durations are rejected');

assert.ok(isSlotTaken(new Error('SQLITE_CONSTRAINT: SLOT_TAKEN')));
assert.ok(!isSlotTaken(new Error('something else')));
pass('slot-taken errors are recognised');


// ---------- customer accounts ----------
const SECRET = 'test-secret';
const u1 = await acc.createUser({ email: 'ravi@example.com', name: 'Ravi', phone: '9876543210', password: 'correct horse' });
assert.ok(u1.id && u1.email === 'ravi@example.com');
const stored = (await query('SELECT pass_hash FROM users WHERE id = ?', [u1.id]))[0].pass_hash;
assert.ok(stored.startsWith('s1$') && !stored.includes('correct horse'));
pass('an account is created and the password is stored only as a salted hash');

const dup = await failsWith(acc.createUser({ email: 'ravi@example.com', name: 'X', phone: '9876543211', password: 'whatever12' }));
assert.match(dup, /EMAIL_TAKEN/);
pass('a second account with the same email is refused');

assert.ok((await acc.authenticate('ravi@example.com', 'correct horse')).user);
assert.equal((await acc.authenticate('ravi@example.com', 'wrong password')).error, 'bad');
assert.equal((await acc.authenticate('nobody@example.com', 'correct horse')).error, 'bad');
pass('login works with the right password, fails with a wrong password or unknown email');

// sign-in token
const row1 = await acc.findUserById(u1.id);
const tok = acc.makeToken(row1, SECRET, 60_000);
assert.equal((await acc.userFromToken(tok, SECRET)).id, u1.id);
assert.equal(await acc.userFromToken(tok, 'other-secret'), null);
assert.equal(await acc.userFromToken(tok.slice(0, -2) + 'aa', SECRET), null);
assert.equal(await acc.userFromToken(tok, SECRET, Date.now() + 120_000), null);
assert.equal(await acc.userFromToken('garbage', SECRET), null);
pass('login token: valid one accepted; wrong secret, tampered, expired and garbage tokens rejected');

await acc.setPassword(u1.id, 'brand new pass');
assert.equal(await acc.userFromToken(tok, SECRET), null);
assert.ok((await acc.authenticate('ravi@example.com', 'brand new pass')).user);
assert.equal((await acc.authenticate('ravi@example.com', 'correct horse')).error, 'bad');
pass('changing the password logs out the old session and the old password stops working');

await run('UPDATE users SET blocked = 1 WHERE id = ?', [u1.id]);
assert.equal((await acc.authenticate('ravi@example.com', 'brand new pass')).error, 'blocked');
const row1b = await acc.findUserById(u1.id);
assert.equal(await acc.userFromToken(acc.makeToken(row1b, SECRET, 60_000), SECRET), null);
await run('UPDATE users SET blocked = 0 WHERE id = ?', [u1.id]);
pass('a blocked customer cannot log in and an existing login stops working');

// forgot-password link
const raw = await acc.createResetToken(u1.id);
const hashed = (await query('SELECT token_hash FROM password_resets WHERE user_id = ?', [u1.id]))[0].token_hash;
assert.ok(hashed && hashed !== raw && !hashed.includes(raw));
assert.equal(await acc.resetPasswordWithToken('not-a-token', 'abcdefgh1'), false);
assert.equal(await acc.resetPasswordWithToken(raw, 'reset pass 1'), true);
assert.equal(await acc.resetPasswordWithToken(raw, 'reset pass 2'), false);
assert.ok((await acc.authenticate('ravi@example.com', 'reset pass 1')).user);
pass('reset link works once, is stored hashed, and cannot be reused');

const raw2 = await acc.createResetToken(u1.id);
await run(`UPDATE password_resets SET expires_at = ? WHERE user_id = ?`, [new Date(Date.now() - 1000).toISOString(), u1.id]);
assert.equal(await acc.resetPasswordWithToken(raw2, 'late pass 123'), false);
const raw3a = await acc.createResetToken(u1.id);
const raw3b = await acc.createResetToken(u1.id);
assert.equal(await acc.resetPasswordWithToken(raw3a, 'older link pass'), false);
assert.equal(await acc.resetPasswordWithToken(raw3b, 'newer link pass'), true);
pass('an expired link fails, and asking for a new link cancels the older one');

// bookings are linked to accounts, and an older database file is upgraded in place
const bid = `b${++seq}`;
await run(`INSERT INTO bookings (id, user_id, console_id, customer_name, customer_phone, players, minutes, start_at, end_at, amount_paise, status)
  VALUES (?,?,?,?,?,?,?,?,?,?,?)`, [bid, u1.id, cons['PS4 #1'].id, 'Ravi', '9876543210', 2, 60, at(20), at(21), 24900, 'confirmed']);
assert.equal((await query('SELECT user_id FROM bookings WHERE id = ?', [bid]))[0].user_id, u1.id);
pass('a booking is linked to the account that made it');

{
  const { createClient } = await import('@libsql/client');
  const oldFile = path.join(dir, 'old.db');
  const c = createClient({ url: `file:${oldFile}` });
  // the real table layout of the previous version (before accounts existed)
  await c.execute(`CREATE TABLE consoles (
     id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE,
     type TEXT NOT NULL CHECK (type IN ('PS2','PS4')), controllers INTEGER NOT NULL CHECK (controllers BETWEEN 1 AND 8),
     active INTEGER NOT NULL DEFAULT 1)`);
  await c.execute(`CREATE TABLE bookings (
     id TEXT PRIMARY KEY, console_id INTEGER NOT NULL REFERENCES consoles(id),
     customer_name TEXT NOT NULL DEFAULT 'Walk-in', customer_phone TEXT NOT NULL DEFAULT '',
     players INTEGER NOT NULL CHECK (players BETWEEN 1 AND 8), minutes INTEGER NOT NULL CHECK (minutes BETWEEN 30 AND 480),
     start_at TEXT NOT NULL, end_at TEXT NOT NULL, amount_paise INTEGER NOT NULL CHECK (amount_paise >= 0),
     extension_paise INTEGER NOT NULL DEFAULT 0 CHECK (extension_paise >= 0),
     status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN
       ('pending','confirmed','checked_in','expired','no_show','cancelled','needs_refund','refunded')),
     source TEXT NOT NULL DEFAULT 'online' CHECK (source IN ('online','walkin')),
     payment_method TEXT NOT NULL DEFAULT 'online' CHECK (payment_method IN ('online','cash','upi_qr')),
     razorpay_order_id TEXT UNIQUE, razorpay_payment_id TEXT, hold_expires_at TEXT, agreed_terms_at TEXT, checked_in_at TEXT,
     created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), CHECK (end_at > start_at))`);
  await c.execute(`INSERT INTO consoles (name, type, controllers) VALUES ('PS4 #1','PS4',4)`);
  await c.execute(`INSERT INTO bookings (id, console_id, customer_name, customer_phone, players, minutes, start_at, end_at, amount_paise, status)
     VALUES ('old1', 1, 'Old Customer', '9000000000', 2, 60, '2026-12-25T04:30:00.000Z', '2026-12-25T05:30:00.000Z', 24900, 'confirmed')`);
  c.close();
  const r = await (await import('node:child_process')).spawnSync(process.execPath, ['--input-type=module', '-e', `
    process.env.DB_FILE = ${JSON.stringify(oldFile)};
    const { query } = await import(${JSON.stringify(new URL('../lib/db.js', import.meta.url).href)});
    const rows = await query("SELECT id, user_id FROM bookings WHERE id = 'old1'");
    const users = await query("SELECT COUNT(*) AS n FROM users");
    console.log(JSON.stringify({ rows, users }));
    process.exit(0);
  `], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout.trim().split('\n').pop());
  assert.equal(out.rows[0].id, 'old1');
  assert.equal(out.rows[0].user_id, null);
  assert.equal(out.users[0].n, 0);
}
pass('a database file from the earlier version is upgraded without losing its bookings');

// ---------- live floor on the booking page ----------
{
  const day = '2027-02-10'; // far from every other test booking
  const ist = (h, m = 0) => new Date(`${day}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00+05:30`);
  const put = async (console_id, from, to, status = 'confirmed') => {
    const id = `b${++seq}`;
    await run(`INSERT INTO bookings (id, console_id, customer_name, customer_phone, players, minutes, start_at, end_at, amount_paise, status)
      VALUES (?,?,?,?,?,?,?,?,?,?)`, [id, console_id, 'Live Test', '9000000001', 2, 60, from.toISOString(), to.toISOString(), 24900, status]);
  };
  const ps4a = cons['PS4 #1'].id, ps4b = cons['PS4 #2'].id;

  let st = await getLiveStatus(ist(15));
  assert.equal(st.open, true);
  assert.equal(st.consoles.length, 4);
  assert.equal(st.freeCount, 4);
  assert.deepEqual(st.consoles.map((c) => c.name), ['PS4 #1', 'PS4 #2', 'PS2 #1', 'PS2 #2']);
  assert.deepEqual(st.consoles.map((c) => c.controllers), [4, 4, 5, 2]);

  await put(ps4a, ist(14, 30), ist(15, 30));          // playing now
  await put(ps4a, ist(15, 30), ist(16, 30));          // straight after: still busy
  await put(ps4a, ist(18), ist(19));                  // later gap: does not count
  await put(ps4b, ist(15, 15), ist(16), 'confirmed'); // starts later than "now": free now
  await put(ps4b, ist(14), ist(15, 30), 'cancelled'); // cancelled bookings never block
  st = await getLiveStatus(ist(15));
  const a = st.consoles.find((c) => c.name === 'PS4 #1'), b = st.consoles.find((c) => c.name === 'PS4 #2');
  assert.equal(a.busy, true);
  assert.match(a.freeAt, /^4:30\s?pm$/i);
  assert.equal(b.busy, false);
  assert.match(b.nextAt, /^3:15\s?pm$/i);          // free now, next booking starts at 3:15 pm
  assert.equal(a.nextAt, null);                      // busy consoles show when they free up instead
  assert.ok(a.pct > 0 && a.pct < 100, `progress ${a.pct}`);
  assert.equal(a.pct, 25);                           // back-to-back 14:30 to 16:30 is 120 min; at 15:00 it is 30 min in
  assert.equal(st.hoursLabel, '10 am – 10 pm');
  assert.match(st.asOf, /^3:00\s?pm$/i);
  assert.equal(st.freeCount, 3);
  assert.ok(!JSON.stringify(st).includes('Live Test') && !JSON.stringify(st).includes('9000000001'));

  st = await getLiveStatus(ist(7));
  assert.equal(st.open, false);
  assert.equal(st.freeCount, 0);
  assert.match(st.opensLabel, /^10:00 AM$/);
  assert.ok(st.consoles.every((c) => !c.busy));
  st = await getLiveStatus(ist(23));
  assert.equal(st.open, false);
  assert.match(st.opensLabel, /^tomorrow 10:00 AM$/);
}
pass('live floor: shows who is playing now, progress, next booking (chained bookings, not cancelled ones), free counts, closed hours, and no customer details');

console.log(`\n${n} database checks passed`);
fs.rmSync(dir, { recursive: true, force: true });
process.exit(0);
