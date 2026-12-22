'use client';
import { useState } from 'react';
import { fmtDate } from '@/lib/time';

export default function CustomersAdmin({ initial }) {
  const [rows, setRows] = useState(initial);
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState(null); // { ok, text }
  const [busy, setBusy] = useState('');

  async function act(row, action) {
    if (action === 'block' && !confirm(`Block ${row.name}? They will be logged out and cannot book.`)) return;
    if (action === 'resetpw' && !confirm(`Set a new temporary password for ${row.name}?`)) return;
    setBusy(row.id + action);
    setMsg(null);
    try {
      const r = await fetch('/api/admin/customers', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: row.id, action }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Failed');
      if (action === 'resetpw') {
        setMsg({ ok: true, text: `New password for ${row.name} (${row.email}): ${j.tempPassword}  Tell them to log in and change it under My bookings.` });
      } else {
        setRows((all) => all.map((x) => (x.id === row.id ? { ...x, blocked: j.blocked ? 1 : 0 } : x)));
        setMsg({ ok: true, text: `${row.name} is now ${j.blocked ? 'blocked' : 'unblocked'}.` });
      }
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    }
    setBusy('');
  }

  const needle = q.trim().toLowerCase();
  const shown = needle
    ? rows.filter((r) => `${r.name} ${r.email} ${r.phone}`.toLowerCase().includes(needle))
    : rows;

  return (
    <>
      <div className="admin-bar">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email or phone" style={{ minWidth: 260 }} />
        <span className="spacer" />
        <span className="muted small">{rows.length} customer{rows.length === 1 ? '' : 's'}</span>
      </div>
      {msg && <div className={`notice ${msg.ok ? 'ok' : 'bad'}`} style={{ userSelect: 'all' }}>{msg.text}</div>}
      <div className="table-wrap">
        <table className="t">
          <thead>
            <tr><th>Name</th><th>Email</th><th>Phone</th><th>Joined</th><th className="num">Bookings</th><th className="num">Missed</th><th /></tr>
          </thead>
          <tbody>
            {shown.length === 0 && <tr><td colSpan={7} className="muted">No customers found.</td></tr>}
            {shown.map((r) => (
              <tr key={r.id} style={r.blocked ? { opacity: 0.6 } : undefined}>
                <td>{r.name} {r.blocked ? <span className="badge red">Blocked</span> : null}</td>
                <td>{r.email}</td>
                <td>{r.phone}</td>
                <td>{fmtDate(r.created_at)}</td>
                <td className="num">{r.bookings}</td>
                <td className="num">{r.missed}</td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <button className="btn ghost sm" disabled={!!busy} onClick={() => act(r, 'resetpw')}>New password</button>{' '}
                  {r.blocked
                    ? <button className="btn ghost sm" disabled={!!busy} onClick={() => act(r, 'unblock')}>Unblock</button>
                    : <button className="btn red sm" disabled={!!busy} onClick={() => act(r, 'block')}>Block</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">
        &quot;Missed&quot; counts bookings you marked as no-show. Blocking logs the customer out and stops them booking.
        &quot;New password&quot; is for customers who forgot theirs when email is not set up.
      </p>
    </>
  );
}
