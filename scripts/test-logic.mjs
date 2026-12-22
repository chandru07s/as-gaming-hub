// Pure-logic checks: prices, IST time helpers, report maths. Run: node scripts/test-logic.mjs
import assert from 'node:assert/strict';
import { getPriceRupees, getExtendRupees, PRICES, playerOptions, maxControllers } from '../lib/pricing.js';
import { istDateString, istMoment, addDays, isValidDateString, rupees } from '../lib/time.js';
import { monthRange, isValidMonth, summarize } from '../lib/reports.js';
import { cleanPhone, isPhone, cleanEmail, isEmail, cleanName, isName, passwordProblem } from '../lib/validate.js';

let n = 0;
const ok = (name, fn) => { fn(); n += 1; console.log('PASS', name); };

ok('prices match the printed boards (spot checks)', () => {
  assert.equal(getPriceRupees('PS4', 60, 4), 400);  // the owner's example
  assert.equal(getPriceRupees('PS4', 30, 4), 250);
  assert.equal(getPriceRupees('PS4', 90, 3), 475);
  assert.equal(getPriceRupees('PS4', 120, 4), 750);
  assert.equal(getPriceRupees('PS2', 30, 1), 59);
  assert.equal(getPriceRupees('PS2', 120, 4), 509);
  assert.equal(getPriceRupees('PS2', 90, 2), 229);
});

ok('every price rises with players and time', () => {
  for (const type of Object.keys(PRICES)) {
    const n = PRICES[type][30].length;
    for (const m of [30, 60, 90, 120]) {
      const row = PRICES[type][m];
      assert.equal(row.length, n);
      for (let i = 1; i < n; i++) assert.ok(row[i] > row[i - 1], `${type} ${m} players`);
    }
    for (let p = 1; p <= 4; p++) {
      for (const [a, b] of [[30, 60], [60, 90], [90, 120]]) {
        assert.ok(PRICES[type][b][p - 1] > PRICES[type][a][p - 1]);
      }
    }
  }
});

ok('invalid inputs are rejected', () => {
  assert.equal(getPriceRupees('PS5', 60, 2), null);
  assert.equal(getPriceRupees('PS4', 45, 2), null);
  assert.equal(getPriceRupees('PS4', 60, 5), null); // PS4 has 4 controllers
  assert.equal(getPriceRupees('PS4', 60, 0), null);
  assert.equal(getPriceRupees('PS4', 60, 1.5), null);
});

ok('players offered follow the controllers: PS4 up to 4, PS2 up to 5', () => {
  assert.deepEqual(playerOptions('PS4'), [1, 2, 3, 4]);
  assert.deepEqual(playerOptions('PS2'), [1, 2, 3, 4, 5]);
  assert.equal(maxControllers('PS4'), 4);
  assert.equal(maxControllers('PS2'), 5);
  assert.ok(getPriceRupees('PS2', 60, 5) > getPriceRupees('PS2', 60, 4));
});

ok('extension uses the 30-minute rate', () => {
  assert.equal(getExtendRupees('PS4', 4), 250);
  assert.equal(getExtendRupees('PS2', 1), 59);
});

ok('IST date helpers', () => {
  assert.equal(istDateString(new Date('2026-12-22T19:00:00Z')), '2026-12-23'); // 00:30 IST next day
  assert.equal(istDateString(new Date('2026-12-22T18:29:00Z')), '2026-12-22');
  assert.equal(istMoment('2026-12-25', 10).toISOString(), '2026-12-25T04:30:00.000Z');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.ok(isValidDateString('2026-12-22'));
  assert.ok(!isValidDateString('22-12-2026'));
  assert.equal(rupees(40000), '₹400');
});

ok('month range and validation', () => {
  const { start, end } = monthRange('2026-12');
  assert.equal(start.toISOString(), '2026-11-30T18:30:00.000Z');
  assert.equal(end.toISOString(), '2026-12-31T18:30:00.000Z');
  assert.ok(isValidMonth('2026-02'));
  assert.ok(!isValidMonth('2026-13'));
  assert.ok(!isValidMonth('2026-1'));
});

ok('report summary splits online/counter and ignores refunds', () => {
  const T = (d) => `2026-12-${d}T05:00:00.000Z`;
  const rows = [
    { status: 'confirmed', source: 'online', amount_paise: 40000, extension_paise: 0, start_at: T('10'), console_type: 'PS4' },
    { status: 'checked_in', source: 'online', amount_paise: 40000 + 25000, extension_paise: 25000, start_at: T('10'), console_type: 'PS4' },
    { status: 'checked_in', source: 'walkin', amount_paise: 9900, extension_paise: 0, start_at: T('11'), console_type: 'PS2' },
    { status: 'no_show', source: 'online', amount_paise: 14900, extension_paise: 0, start_at: T('11'), console_type: 'PS4' },
    { status: 'needs_refund', source: 'online', amount_paise: 20000, extension_paise: 0, start_at: T('11'), console_type: 'PS4' },
    { status: 'refunded', source: 'online', amount_paise: 10000, extension_paise: 0, start_at: T('11'), console_type: 'PS4' },
    { status: 'cancelled', source: 'walkin', amount_paise: 5900, extension_paise: 0, start_at: T('11'), console_type: 'PS2' },
  ];
  const s = summarize(rows);
  assert.equal(s.totals.count, 4);
  assert.equal(s.totals.online, 40000 + 40000 + 14900);
  assert.equal(s.totals.counter, 25000 + 9900);
  assert.equal(s.totals.total, 40000 + 65000 + 9900 + 14900);
  assert.equal(s.totals.noShows, 1);
  assert.equal(s.totals.refundDueCount, 1);
  assert.equal(s.totals.refundDue, 20000);
  assert.equal(s.totals.refunded, 10000);
  assert.equal(s.byType.PS2.paise, 9900);
  assert.equal(s.days.length, 2);
  assert.equal(s.days[0].date, '2026-12-11'); // newest first
});


ok('account input checks: phone, email, name, password', () => {
  assert.equal(cleanPhone('+91 98765-43210'), '9876543210');
  assert.equal(cleanPhone('09876543210'), '9876543210');
  assert.ok(isPhone('9876543210') && !isPhone('1234567890') && !isPhone('98765'));
  assert.equal(cleanEmail('  Ravi@Example.COM '), 'ravi@example.com');
  assert.ok(isEmail('a@b.co') && !isEmail('a@b') && !isEmail('a b@c.com') && !isEmail('plain'));
  assert.equal(cleanName('  Ravi   Kumar '), 'Ravi Kumar');
  assert.ok(isName('Al') && !isName('A') && !isName('x'.repeat(61)));
  assert.equal(passwordProblem('12345678'), '');
  assert.ok(passwordProblem('short') && passwordProblem('') && passwordProblem(undefined));
});

console.log(`\n${n} logic checks passed`);
