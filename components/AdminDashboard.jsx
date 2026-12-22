'use client';
import { useCallback, useEffect, useState } from 'react';
import { DURATIONS, LATE_GRACE_MIN, EXTEND_STEP_MIN } from '@/lib/config';
import { getPriceRupees, getExtendRupees } from '@/lib/pricing';
import { fmtTime, fmtDate, rupees, addDays, fmtDateString, istDateString } from '@/lib/time';

const PAY = { online: 'Paid online', cash: 'Cash', upi_qr: 'UPI QR' };
const STATUS = {
  pending: ['Awaiting payment', 'amber'],
  confirmed: ['Booked', ''],
  checked_in: ['Playing', 'green'],
  no_show: ['Missed', 'red'],
  cancelled: ['Cancelled', 'red'],
  needs_refund: ['Refund due', 'amber'],
  refunded: ['Refunded', ''],
};
const durLabel = (m) => (m % 60 === 0 ? `${m / 60} hr` : m < 60 ? `${m} min` : `${Math.floor(m / 60)}½ hr`);

async function post(url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (r.status === 401) { location.reload(); throw new Error('Session expired'); }
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || 'Failed');
  return j;
}

function BookingCard({ b, console: c, now, busy, onAction }) {
  const start = new Date(b.start_at).getTime();
  const end = new Date(b.end_at).getTime();
  const [label, tone] = STATUS[b.status] || [b.status, ''];
  const lateMin = b.status === 'confirmed' ? Math.floor((now - start) / 60000) : 0;
  const isLate = b.status === 'confirmed' && lateMin > LATE_GRACE_MIN;
  const left = Math.ceil((end - now) / 60000);
  const dim = ['pending', 'no_show', 'cancelled', 'refunded', 'needs_refund'].includes(b.status);
  const extra = getExtendRupees(c.type, b.players);

  let timing = '';
  if (b.status === 'checked_in') timing = left > 0 ? `${left} min left` : `TIME UP (${-left} min over)`;
  else if (b.status === 'confirmed') timing = lateMin > 0 ? `Late by ${lateMin} min` : start - now < 3 * 3600_000 ? `Starts in ${Math.max(0, Math.ceil((start - now) / 60000))} min` : '';

  return (
    <div className={`bk ${isLate ? 'late' : ''} ${b.status === 'checked_in' ? 'live' : ''} ${dim ? 'dim' : ''}`}>
      <div className="top">
        <span>{fmtTime(b.start_at)} – {fmtTime(b.end_at)}</span>
        <span>{rupees(b.amount_paise)}</span>
      </div>
      <div className="meta">
        <b style={{ color: 'var(--ink)' }}>{b.customer_name}</b> · {b.players}P · {durLabel(b.minutes)}
        {b.customer_phone && <> · <a href={`tel:${b.customer_phone}`}>{b.customer_phone}</a></>}
        <br />
        <span className={`badge ${tone}`}>{label}</span>{' '}
        <span className="badge">{PAY[b.payment_method]}</span>
        {b.extension_paise > 0 && <> <span className="badge amber">+{rupees(b.extension_paise)} extended</span></>}
        {timing && <> <b style={{ color: b.status === 'checked_in' && left <= 0 ? 'var(--bad)' : isLate ? 'var(--bad)' : 'var(--ink)' }}>{timing}</b></>}
      </div>
      <div className="actions">
        {b.status === 'confirmed' && (
          <>
            <button className="btn sm" disabled={busy} onClick={() => onAction(b, 'checkin')}>Check in</button>
            {isLate && <button className="btn sm red" disabled={busy} onClick={() => onAction(b, 'noshow')}>No-show</button>}
            <button className="btn sm ghost" disabled={busy} onClick={() => onAction(b, 'cancel')}>Cancel</button>
          </>
        )}
        {b.status === 'checked_in' && extra && (
          <button className="btn sm" disabled={busy} onClick={() => onAction(b, 'extend', extra)}>
            +{EXTEND_STEP_MIN} min (₹{extra})
          </button>
        )}
      </div>
    </div>
  );
}

function WalkIn({ consoles, bookings, now, onDone, setError }) {
  const [consoleId, setConsoleId] = useState('');
  const [players, setPlayers] = useState(2);
  const [minutes, setMinutes] = useState(60);
  const [method, setMethod] = useState('upi_qr');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  const c = consoles.find((x) => String(x.id) === consoleId);
  const maxP = c ? c.controllers : 4;
  const ppl = Math.min(players, maxP);
  const rs = c ? getPriceRupees(c.type, minutes, ppl) : null;
  const inUse = (id) => bookings.some((b) => b.console_id === id && ['pending', 'confirmed', 'checked_in'].includes(b.status)
    && new Date(b.start_at).getTime() <= now && new Date(b.end_at).getTime() > now);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const j = await post('/api/admin/walkin', { consoleId: Number(consoleId), players: ppl, minutes, paymentMethod: method, name });
      onDone(`Started on ${c.name}, ends ${fmtTime(j.booking.end_at)}. Collected ₹${j.rupees}.`);
      setName('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="card" open>
      <summary>＋ Walk-in customer (pay first, then start)</summary>
      <form onSubmit={submit} style={{ marginTop: '.8rem' }}>
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', marginBottom: '1rem' }}>
          <div className="field">
            <label>Console</label>
            <select value={consoleId} onChange={(e) => setConsoleId(e.target.value)} required>
              <option value="">Choose…</option>
              {consoles.map((x) => <option key={x.id} value={x.id}>{x.name} · {x.controllers} controllers {inUse(x.id) ? '(in use)' : '(free)'}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Players</label>
            <select value={ppl} onChange={(e) => setPlayers(Number(e.target.value))}>
              {Array.from({ length: maxP }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Time</label>
            <select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
              {DURATIONS.map((m) => <option key={m} value={m}>{durLabel(m)}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Paid by</label>
            <select value={method} onChange={(e) => setMethod(e.target.value)}>
              <option value="upi_qr">UPI QR</option>
              <option value="cash">Cash</option>
            </select>
          </div>
          <div className="field">
            <label>Name (optional)</label>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
          </div>
        </div>
        <button className="btn" disabled={busy || !c}>
          {c ? `Collected ₹${rs}. Start now` : 'Choose a console'}
        </button>
      </form>
    </details>
  );
}

export default function AdminDashboard({ initialDate }) {
  const [date, setDate] = useState(initialDate);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [busyId, setBusyId] = useState('');
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/admin/bookings?date=${date}`, { cache: 'no-store' });
      if (r.status === 401) { location.reload(); return; }
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setData(j);
      setNow(Date.now());
      setError('');
    } catch (e) {
      setError(e.message || 'Could not load');
    }
  }, [date]);

  useEffect(() => {
    setData(null);
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);

  const say = (m) => { setToast(m); setTimeout(() => setToast(''), 7000); };
  const isToday = date === istDateString(new Date(now));

  async function onAction(b, action, extra) {
    const ask = {
      extend: `Collect ₹${extra} from the customer for ${EXTEND_STEP_MIN} more minutes?`,
      noshow: 'Mark as no-show? The slot is released and the payment is NOT refunded.',
      cancel: b.payment_method === 'online'
        ? 'Cancel this booking? It will move to the refund list.'
        : 'Cancel this booking?',
      refund: `Refund ${rupees(b.amount_paise - b.extension_paise)} to the customer through Razorpay now?`,
      markrefunded: 'Mark as refunded? Only do this if you already refunded it from the Razorpay dashboard.',
    }[action];
    if (ask && !window.confirm(ask)) return;
    setBusyId(b.id);
    setError('');
    try {
      const j = await post('/api/admin/action', { id: b.id, action });
      if (action === 'extend') say(`Extended by ${EXTEND_STEP_MIN} min. Collect ₹${j.collectRupees} now.`);
      if (action === 'refund') say('Refund sent. It reaches the customer in 5–7 working days.');
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId('');
    }
  }

  const consoles = data?.consoles || [];
  const bookings = data?.bookings || [];

  return (
    <>
      <div className="admin-bar">
        <button className="btn ghost sm" onClick={() => setDate(addDays(date, -1))}>‹</button>
        <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        <button className="btn ghost sm" onClick={() => setDate(addDays(date, 1))}>›</button>
        {!isToday && <button className="btn ghost sm" onClick={() => setDate(istDateString())}>Today</button>}
        <strong>{fmtDateString(date)}</strong>
        <span className="spacer" />
        <button className="btn ghost sm" onClick={load}>↻ Refresh</button>
      </div>

      {error && <div className="notice bad">{error}</div>}
      {toast && <div className="notice ok"><b>{toast}</b></div>}

      {data?.refunds?.length > 0 && (
        <div className="card">
          <h2>Refunds to pay ({data.refunds.length})</h2>
          {data.refunds.map((b) => (
            <div key={b.id} className="bk" style={{ padding: '.6rem 0' }}>
              <div className="top">
                <span>{b.customer_name} <a href={`tel:${b.customer_phone}`} style={{ fontWeight: 400 }}>{b.customer_phone}</a></span>
                <span>{rupees(b.amount_paise - b.extension_paise)}</span>
              </div>
              <div className="meta">{fmtDate(b.start_at)}, {fmtTime(b.start_at)} · ID {b.id.slice(0, 8).toUpperCase()}</div>
              <div className="actions">
                <button className="btn sm red" disabled={busyId === b.id} onClick={() => onAction(b, 'refund')}>Refund via Razorpay</button>
                <button className="btn sm ghost" disabled={busyId === b.id} onClick={() => onAction(b, 'markrefunded')}>Already refunded</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {isToday && data && (
        <WalkIn consoles={consoles} bookings={bookings} now={now} setError={setError}
          onDone={(m) => { say(m); load(); }} />
      )}

      {!data && !error && <p className="muted">Loading…</p>}

      <div className="cols">
        {consoles.map((c) => {
          const list = bookings.filter((b) => b.console_id === c.id);
          const playing = list.find((b) => b.status === 'checked_in' && new Date(b.end_at).getTime() > now);
          const over = list.find((b) => b.status === 'checked_in' && new Date(b.end_at).getTime() <= now);
          return (
            <div key={c.id} className="console-col">
              <div className="console-head">
                <span><b>{c.name}</b><span className="sub">{c.controllers} controllers</span></span>
                {isToday && (
                  <span className={`tag ${playing || over ? 'busy' : 'free'}`}>
                    {over ? 'Time up' : playing ? `In use · till ${fmtTime(playing.end_at)}` : 'Free'}
                  </span>
                )}
              </div>
              {list.length === 0 && <div className="empty">No bookings</div>}
              {list.map((b) => (
                <BookingCard key={b.id} b={b} console={c} now={now} busy={busyId === b.id} onAction={onAction} />
              ))}
            </div>
          );
        })}
      </div>
    </>
  );
}
