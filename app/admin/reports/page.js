import { redirect } from 'next/navigation';
import { isAdmin } from '@/lib/auth';
import AdminTabs from '@/components/AdminTabs';
import { fetchMonthBookings, summarize, isValidMonth } from '@/lib/reports';
import { istDateString, rupees, fmtDateString } from '@/lib/time';

export const dynamic = 'force-dynamic';

export default async function Reports({ searchParams }) {
  if (!(await isAdmin())) redirect('/admin');
  const sp = await searchParams;
  const month = isValidMonth(sp?.month) ? sp.month : istDateString().slice(0, 7);

  const rows = await fetchMonthBookings(month);
  const s = summarize(rows);
  const t = s.totals;

  return (
    <>
      <AdminTabs active="reports" />

      <form method="get" className="admin-bar">
        <input type="month" name="month" defaultValue={month} />
        <button className="btn sm">Show</button>
        <span className="spacer" />
        <a className="btn ghost sm" href={`/admin/reports/csv?month=${month}`} style={{ textDecoration: 'none' }}>Download CSV</a>
      </form>

      <div className="stats">
        <div className="stat"><div className="n">{rupees(t.total)}</div><div className="l">Total earned</div></div>
        <div className="stat"><div className="n">{t.count}</div><div className="l">Sessions</div></div>
        <div className="stat"><div className="n">{rupees(t.online)}</div><div className="l">Online payments</div></div>
        <div className="stat"><div className="n">{rupees(t.counter)}</div><div className="l">Counter (walk-in + extensions)</div></div>
        <div className="stat"><div className="n">{rupees(s.estGatewayFee)}</div><div className="l">Est. Razorpay fees (2% + GST)</div></div>
        <div className="stat"><div className="n">{t.noShows}</div><div className="l">Missed bookings (kept)</div></div>
        <div className="stat"><div className="n">{t.refundDueCount}</div><div className="l">Refunds still to pay ({rupees(t.refundDue)})</div></div>
        <div className="stat"><div className="n">{rupees(t.refunded)}</div><div className="l">Refunded this month</div></div>
      </div>

      <h2>By console type</h2>
      <div className="table-wrap">
        <table className="t">
          <thead><tr><th>Type</th><th className="num">Sessions</th><th className="num">Earned</th></tr></thead>
          <tbody>
            {Object.entries(s.byType).map(([k, v]) => (
              <tr key={k}><td>{k}</td><td className="num">{v.count}</td><td className="num">{rupees(v.paise)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>Day by day</h2>
      <div className="table-wrap">
        <table className="t">
          <thead>
            <tr><th>Date</th><th className="num">Sessions</th><th className="num">Online</th><th className="num">Counter</th><th className="num">Total</th></tr>
          </thead>
          <tbody>
            {s.days.length === 0 && <tr><td colSpan={5} className="muted">No bookings this month.</td></tr>}
            {s.days.map((d) => (
              <tr key={d.date}>
                <td>{fmtDateString(d.date)}</td>
                <td className="num">{d.count}</td>
                <td className="num">{rupees(d.online)}</td>
                <td className="num">{rupees(d.counter)}</td>
                <td className="num"><b>{rupees(d.total)}</b></td>
              </tr>
            ))}
            {s.days.length > 0 && (
              <tr className="total">
                <td>Total</td><td className="num">{t.count}</td>
                <td className="num">{rupees(t.online)}</td><td className="num">{rupees(t.counter)}</td>
                <td className="num">{rupees(t.total)}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="muted small">
        Counts sessions that were paid and not refunded (including missed bookings, which are not refunded).
        The fee figure is an estimate. Check your Razorpay settlement report for the exact amount.
      </p>
    </>
  );
}
