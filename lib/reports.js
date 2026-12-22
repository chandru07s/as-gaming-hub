import { query } from './db.js';
import { istMoment, istDateString } from './time.js';

export const REVENUE_STATUSES = ['confirmed', 'checked_in', 'no_show']; // paid and not refunded
export const isValidMonth = (s) => typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);

export function monthRange(month) {
  const [y, m] = month.split('-').map(Number);
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  return {
    start: istMoment(`${month}-01`, 0),
    end: istMoment(`${ny}-${String(nm).padStart(2, '0')}-01`, 0),
  };
}

// Everything booked in the month (by start time), with console name and type.
export async function fetchMonthBookings(month) {
  const { start, end } = monthRange(month);
  return query(
    `SELECT b.*, c.name AS console_name, c.type AS console_type
     FROM bookings b JOIN consoles c ON c.id = b.console_id
     WHERE b.start_at >= ? AND b.start_at < ?
       AND b.status IN ('confirmed','checked_in','no_show','needs_refund','refunded','cancelled')
     ORDER BY b.start_at`,
    [start.toISOString(), end.toISOString()]
  );
}

// Money is in paise (1/100 rupee) throughout.
export function summarize(rows) {
  const days = new Map();
  const byType = { PS4: { count: 0, paise: 0 }, PS2: { count: 0, paise: 0 } };
  const t = { count: 0, total: 0, online: 0, counter: 0, noShows: 0, refundDueCount: 0, refundDue: 0, refunded: 0 };

  for (const b of rows) {
    if (b.status === 'needs_refund') { t.refundDueCount += 1; t.refundDue += b.amount_paise - b.extension_paise; continue; }
    if (b.status === 'refunded') { t.refunded += b.amount_paise - b.extension_paise; continue; }
    if (!REVENUE_STATUSES.includes(b.status)) continue;

    const online = b.source === 'online' ? b.amount_paise - b.extension_paise : 0;
    const counter = b.source === 'walkin' ? b.amount_paise : b.extension_paise;
    const date = istDateString(new Date(b.start_at));
    const d = days.get(date) || { date, count: 0, online: 0, counter: 0, total: 0 };
    d.count += 1; d.online += online; d.counter += counter; d.total += online + counter;
    days.set(date, d);

    t.count += 1; t.online += online; t.counter += counter; t.total += online + counter;
    if (b.status === 'no_show') t.noShows += 1;
    const ty = byType[b.console_type];
    if (ty) { ty.count += 1; ty.paise += online + counter; }
  }

  return {
    days: [...days.values()].sort((a, b) => (a.date < b.date ? 1 : -1)),
    byType,
    totals: t,
    estGatewayFee: Math.round(t.online * 0.0236), // 2% + 18% GST, an estimate
  };
}
