// End-to-end run against a RUNNING site in demo mode (real server, real database file).
//   1) start the site with no Razorpay keys, e.g.:  npm run build && npm start
//   2) node scripts/e2e.mjs http://localhost:3000
import assert from 'node:assert/strict';

const BASE = (process.argv[2] || 'http://localhost:3000').replace(/\/$/, '');
let n = 0;
const pass = (m) => { n += 1; console.log('PASS', m); };

const IST_MS = 330 * 60_000;
const pad = (x) => String(x).padStart(2, '0');
const ymd = (d) => { const t = new Date(d.getTime() + IST_MS); return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`; };
const tomorrow = ymd(new Date(Date.now() + 86_400_000));
const slotAt = (h, m = 0, day = tomorrow) => new Date(`${day}T${pad(h)}:${pad(m)}:00+05:30`).toISOString();

async function api(method, url, body, cookie) {
  const r = await fetch(BASE + url, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'manual',
  });
  let json = null;
  const text = await r.text();
  try { json = JSON.parse(text); } catch {}
  return { status: r.status, json, text, headers: r.headers };
}
let phoneSeq = 6000000000 + Math.floor(Math.random() * 90_000_000);
const phone = () => String(phoneSeq++);
const order = (o) => api('POST', '/api/create-order', {
  name: 'Test User', phone: phone(), agreedToTerms: true, ...o,
});
const avail = (type, minutes, players, date = tomorrow) =>
  api('GET', `/api/availability?type=${type}&date=${date}&minutes=${minutes}&players=${players}`);
const freeAt = (a, iso) => a.json.slots.find((s) => s.iso === iso)?.free;

// ---------- availability rules ----------
let a = await avail('PS2', 60, 5);
assert.equal(a.status, 200);
assert.equal(freeAt(a, slotAt(10)), 1);
pass('PS2 with 5 players: only the 5-controller console fits (1 free)');
a = await avail('PS2', 60, 2);
assert.equal(freeAt(a, slotAt(10)), 2);
pass('PS2 with 2 players: both PS2 consoles fit (2 free)');
a = await avail('PS4', 60, 4);
assert.equal(freeAt(a, slotAt(10)), 2);
pass('PS4 with 4 players: 2 free');
assert.equal((await avail('PS4', 60, 5)).status, 400);
assert.equal((await avail('PS2', 60, 6)).status, 400);
pass('PS4 refuses 5 players, PS2 refuses 6');
assert.equal((await avail('PS4', 45, 2)).status, 400);
assert.equal((await avail('PS4', 60, 2, '2020-01-01')).status, 400);
pass('bad duration / past date rejected');

// ---------- booking and demo payment ----------
const noTick = await order({ type: 'PS2', players: 2, minutes: 60, start: slotAt(11), agreedToTerms: false });
assert.equal(noTick.status, 400);
pass('cannot book without accepting the no-refund policy');

const o1 = await order({ type: 'PS2', players: 2, minutes: 60, start: slotAt(11) });
assert.equal(o1.status, 200);
assert.equal(o1.json.demo, true);
assert.ok(!('keyId' in o1.json), 'no Razorpay key is exposed in demo mode');
pass('2 players on PS2 creates a demo order');

a = await avail('PS2', 60, 2);
assert.equal(freeAt(a, slotAt(11)), 1);
pass('while unpaid, the slot is held (one PS2 left)');

const pay1 = await api('POST', '/api/demo-pay', { bookingId: o1.json.bookingId });
assert.equal(pay1.status, 200);
const page = await api('GET', `/booking/${o1.json.bookingId}`);
assert.equal(page.status, 200);
assert.match(page.text, /Booking confirmed/);
assert.match(page.text, /PS2 #2/);
pass('paying confirms the booking, and the 2-player group got the 2-controller PS2 (PS2 #2)');

assert.equal((await api('POST', '/api/demo-pay', { bookingId: o1.json.bookingId })).status, 200);
pass('paying twice is harmless');
assert.equal((await api('POST', '/api/demo-pay', { bookingId: 'nope' })).status, 404);
pass('demo-pay rejects unknown bookings');

// a 3-player group needs the 5-controller PS2 -> gets PS2 #1; then 2 more players have nothing left
const o2 = await order({ type: 'PS2', players: 3, minutes: 60, start: slotAt(11) });
assert.equal(o2.status, 200);
await api('POST', '/api/demo-pay', { bookingId: o2.json.bookingId });
assert.match((await api('GET', `/booking/${o2.json.bookingId}`)).text, /PS2 #1/);
pass('3 players go to the 5-controller PS2 (PS2 #1)');
const o3 = await order({ type: 'PS2', players: 2, minutes: 60, start: slotAt(11) });
assert.equal(o3.status, 409);
pass('a third PS2 group at the same time is refused (both PS2 consoles taken)');
a = await avail('PS2', 60, 2);
assert.equal(freeAt(a, slotAt(11)), 0);
pass('availability shows that time as full');
a = await avail('PS2', 60, 2);
assert.equal(freeAt(a, slotAt(10, 30)), 0, 'overlapping start 10:30 is also full');
assert.equal(freeAt(a, slotAt(12)), 2);
pass('overlapping start times are full, back-to-back is free');

// ---------- race: 6 people press Pay for the same PS4 slot, only 2 consoles ----------
const race = await Promise.all(Array.from({ length: 6 }, () => order({ type: 'PS4', players: 4, minutes: 60, start: slotAt(15) })));
const won = race.filter((r) => r.status === 200).length;
const lost = race.filter((r) => r.status === 409).length;
assert.equal(won, 2);
assert.equal(lost, 4);
pass('6 simultaneous bookings for 2 PS4s: exactly 2 succeed, 4 are told the slot is taken');

// ---------- validation ----------
assert.equal((await order({ type: 'PS4', players: 5, minutes: 60, start: slotAt(17) })).status, 400);
assert.equal((await order({ type: 'PS4', players: 2, minutes: 60, start: slotAt(17, 15) })).status, 400);
assert.equal((await order({ type: 'PS4', players: 2, minutes: 120, start: slotAt(21) })).status, 400);
assert.equal((await order({ type: 'PS4', players: 2, minutes: 60, start: slotAt(9) })).status, 400);
assert.equal((await order({ type: 'PS4', players: 2, minutes: 60, start: slotAt(17), phone: '12345' })).status, 400);
pass('5 PS4 players, off-grid time, past closing, before opening and bad phone are all refused');

// holds per phone are limited, and a retry on the same time replaces your own hold
const samePhone = phone();
const h1 = await order({ type: 'PS4', players: 2, minutes: 30, start: slotAt(17), phone: samePhone });
const h1b = await order({ type: 'PS4', players: 2, minutes: 30, start: slotAt(17), phone: samePhone });
assert.equal(h1.status, 200);
assert.equal(h1b.status, 200);
pass('closing the payment window and pressing Pay again works (own hold is replaced)');
await order({ type: 'PS4', players: 2, minutes: 30, start: slotAt(17, 30), phone: samePhone });
const h3 = await order({ type: 'PS4', players: 2, minutes: 30, start: slotAt(18), phone: samePhone });
assert.equal(h3.status, 429);
pass('one phone number cannot hold more than 2 unpaid slots');

// ---------- the real Razorpay routes must reject forged calls ----------
assert.equal((await api('POST', '/api/verify-payment', { razorpay_order_id: 'o', razorpay_payment_id: 'p', razorpay_signature: 'bad' })).status, 400);
assert.equal((await api('POST', '/api/razorpay-webhook', { event: 'payment.captured' })).status, 400);
pass('forged payment signatures and webhooks are rejected');

// ---------- staff dashboard ----------
assert.equal((await api('GET', '/api/admin/bookings')).status, 401);
assert.equal((await api('POST', '/api/admin/action', { id: 'x', action: 'checkin' })).status, 401);
assert.equal((await api('GET', '/admin/reports/csv')).status, 401);
pass('dashboard API is closed without login');
assert.equal((await api('POST', '/api/admin/login', { password: 'wrong' })).status, 401);
const login = await api('POST', '/api/admin/login', { password: 'admin123' });
assert.equal(login.status, 200);
const cookie = login.headers.get('set-cookie').split(';')[0];
pass('demo staff password works, wrong one does not');

let day = await api('GET', `/api/admin/bookings?date=${tomorrow}`, null, cookie);
assert.equal(day.status, 200);
assert.deepEqual(day.json.consoles.map((c) => `${c.name}:${c.controllers}`), ['PS4 #1:4', 'PS4 #2:4', 'PS2 #1:5', 'PS2 #2:2']);
pass('dashboard lists the 4 consoles with their controller counts');
const mine = day.json.bookings.find((b) => b.id === o1.json.bookingId);
assert.equal(mine.status, 'confirmed');
assert.equal(mine.console_name, 'PS2 #2');

const act = (id, action) => api('POST', '/api/admin/action', { id, action }, cookie);
let r = await act(mine.id, 'checkin');
assert.equal(r.json.booking.status, 'checked_in');
pass('check in');
r = await act(mine.id, 'extend');
assert.equal(r.status, 200);
assert.equal(r.json.collectRupees, 99); // PS2, 2 players, 30 min
assert.equal(r.json.booking.minutes, 90);
assert.equal(r.json.booking.extension_paise, 9900);
pass('extend +30 min charges the 30-minute rate (₹99 for 2 players on PS2)');

// try to extend the group that has a booking right after it (book 12:00 on PS2 #2, then extend the 11:00 one again)
const o4 = await order({ type: 'PS2', players: 2, minutes: 30, start: slotAt(12, 30) });
await api('POST', '/api/demo-pay', { bookingId: o4.json.bookingId });
r = await act(mine.id, 'extend'); // 11:00-12:30 -> 13:00, but 12:30 is booked on that console
assert.equal(r.status, 409);
pass('cannot extend into the next booking on the same console');

// walk-in
const walk = (b) => api('POST', '/api/admin/walkin', b, cookie);
const ps4 = day.json.consoles.find((c) => c.name === 'PS4 #1');
const ps2small = day.json.consoles.find((c) => c.name === 'PS2 #2');
let w = await walk({ consoleId: ps4.id, players: 4, minutes: 60, paymentMethod: 'cash', name: 'Walk Rahul' });
assert.equal(w.status, 200);
assert.equal(w.json.rupees, 400);
pass('walk-in: 4 players, 1 hour on PS4 = ₹400, started now');
w = await walk({ consoleId: ps4.id, players: 2, minutes: 30, paymentMethod: 'cash' });
assert.equal(w.status, 409);
pass('walk-in on a console already in use is refused');
w = await walk({ consoleId: ps2small.id, players: 3, minutes: 30, paymentMethod: 'upi_qr' });
assert.equal(w.status, 400);
pass('walk-in: 3 players on the 2-controller PS2 is refused');

// cancel + refund
const o5 = await order({ type: 'PS4', players: 1, minutes: 30, start: slotAt(19) });
await api('POST', '/api/demo-pay', { bookingId: o5.json.bookingId });
r = await act(o5.json.bookingId, 'cancel');
assert.equal(r.json.booking.status, 'needs_refund');
a = await avail('PS4', 30, 1);
assert.ok(freeAt(a, slotAt(19)) >= 1);
day = await api('GET', `/api/admin/bookings?date=${tomorrow}`, null, cookie);
assert.ok(day.json.refunds.some((b) => b.id === o5.json.bookingId));
r = await act(o5.json.bookingId, 'refund');
assert.equal(r.json.booking.status, 'refunded');
pass('cancelling a paid booking frees the slot, lists it for refund, and refunding closes it');

// no-show
const o6 = await order({ type: 'PS4', players: 1, minutes: 30, start: slotAt(20) });
await api('POST', '/api/demo-pay', { bookingId: o6.json.bookingId });
r = await act(o6.json.bookingId, 'noshow');
assert.equal(r.json.booking.status, 'no_show');
pass('no-show marks the booking missed');

assert.equal((await act('does-not-exist', 'checkin')).status, 404);
assert.equal((await act(mine.id, 'checkin')).status, 409);
pass('stale or unknown actions are refused');

// reports
const month = tomorrow.slice(0, 7);
const rep = await api('GET', `/admin/reports?month=${month}`, null, cookie);
assert.equal(rep.status, 200);
assert.match(rep.text, /Total earned/);
const csv = await api('GET', `/admin/reports/csv?month=${month}`, null, cookie);
assert.equal(csv.status, 200);
assert.match(csv.text, /Booking ID/);
assert.match(csv.text, /PS2 #2/);
pass('reports page and CSV download work');

console.log(`\n${n} end-to-end checks passed`);
