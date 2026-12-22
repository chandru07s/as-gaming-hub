import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { fetchMonthBookings, isValidMonth } from '@/lib/reports';
import { istDateString, fmtTime } from '@/lib/time';

export const dynamic = 'force-dynamic';

// Customer-typed text can start with = + - @ which spreadsheets run as formulas. Defuse it.
function cell(v) {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export async function GET(req) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Not logged in' }, { status: 401 });
  const m = new URL(req.url).searchParams.get('month');
  const month = isValidMonth(m) ? m : istDateString().slice(0, 7);

  const rows = await fetchMonthBookings(month);
  const head = ['Date', 'Start', 'End', 'Console', 'Name', 'Phone', 'Players', 'Minutes', 'Source', 'Payment', 'Amount (Rs)', 'Counter part (Rs)', 'Status', 'Booking ID'];
  const lines = [head.map(cell).join(',')];
  for (const b of rows) {
    lines.push([
      istDateString(new Date(b.start_at)), fmtTime(b.start_at), fmtTime(b.end_at),
      b.console_name, b.customer_name, b.customer_phone, b.players, b.minutes,
      b.source, b.payment_method, b.amount_paise / 100, b.extension_paise / 100, b.status, b.id,
    ].map(cell).join(','));
  }

  return new NextResponse('\ufeff' + lines.join('\r\n'), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="bookings-${month}.csv"`,
    },
  });
}
