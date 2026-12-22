// Tests the real database layer (SQLite via libSQL) on a throw-away file. Run: node scripts/test-db.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ashub-'));
process.env.DB_FILE = path.join(dir, 'test.db');
delete process.env.TURSO_DATABASE_URL;

const { query, run, isSlotTaken } = await import('../lib/db.js');
const { confirmBooking, getBooking, eligibleConsoles } = await import('../lib/server.js');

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

console.log(`\n${n} database checks passed`);
fs.rmSync(dir, { recursive: true, force: true });
process.exit(0);
