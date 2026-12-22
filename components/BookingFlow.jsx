'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import PayButton from './PayButton';
import { CONSOLES, CONSOLE_TYPES, TYPE_LABELS, DURATIONS, BOOK_AHEAD_DAYS, HOLD_MINUTES, HOURS, SHOP } from '@/lib/config';
import { getPriceRupees, playerOptions } from '@/lib/pricing';
import { upcomingDates, fmtDateString, fmtTime } from '@/lib/time';

const durLabel = (m) => (m === 30 ? '30 minutes' : m === 60 ? '1 hour' : m === 90 ? '1½ hours' : '2 hours');

// Live floor: which console is free right now. Times and counts only, no customer details.
function LiveFloor({ status }) {
  const closed = !status.open;
  const countClass = closed ? 'off' : status.freeCount === 0 ? 'full' : '';
  return (
    <section className="card tile live" aria-label="Live floor">
      <div className="live-head">
        <h2>Live floor</h2>
        <span className={`count ${countClass}`} role="status">
          {closed ? 'Closed now' : status.freeCount === 0 ? 'All busy' : `${status.freeCount} of ${status.total} free`}
        </span>
      </div>
      <p className="sub">Updated {status.asOf}{closed ? ` · opens ${status.opensLabel}` : ''}</p>
      <div className="cons">
        {status.consoles.map((c) => {
          const tone = closed ? 'closed' : c.busy ? 'busy' : 'free';
          return (
            <div key={c.name} className={`con ${tone}`}>
              <div className="ch">
                <b>{c.name}</b>
                <span className={`st ${tone}`}>{closed ? 'Closed' : c.busy ? 'Playing' : 'Free now'}</span>
              </div>
              <div className="bars" aria-label={`${c.controllers} controllers`}>
                {Array.from({ length: c.controllers }, (_, i) => <i key={i} />)}
                <span>{c.controllers} controllers</span>
              </div>
              {c.busy && <div className="meter" aria-hidden="true"><u style={{ width: `${c.pct}%` }} /></div>}
              <div className="next">
                {closed ? `Opens ${status.opensLabel}`
                  : c.busy ? `Free from ${c.freeAt}`
                  : c.nextAt ? `Next booking at ${c.nextAt}` : 'No more bookings today'}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

const PadArt = () => (
  <svg className="pad-art" viewBox="0 0 72 44" aria-hidden="true">
    <path d="M18 4H54C61 4 66 9 68 17L70 31C71 37 67 41 62 41C58 41 56 39 54 35L52 31H20L18 35C16 39 14 41 10 41C5 41 1 37 2 31L4 17C6 9 11 4 18 4Z" fill="rgba(120,140,255,.1)" stroke="currentColor" strokeWidth="1.8" />
    <path d="M18 9v12M12 15h12" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    <circle cx="54" cy="10" r="2.4" fill="currentColor" /><circle cx="60" cy="16" r="2.4" fill="currentColor" />
    <circle cx="54" cy="22" r="2.4" fill="currentColor" /><circle cx="48" cy="16" r="2.4" fill="currentColor" />
    <circle cx="29" cy="25" r="4" fill="none" stroke="currentColor" strokeWidth="1.8" />
    <circle cx="43" cy="25" r="4" fill="none" stroke="currentColor" strokeWidth="1.8" />
  </svg>
);

const hourShort = (h) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`;

export default function BookingFlow({ user, initial = null, last = null, status = null }) {
  const router = useRouter();
  const [type, setType] = useState(initial?.type ?? 'PS4');
  const [players, setPlayers] = useState(initial?.players ?? 2);
  const [minutes, setMinutes] = useState(initial?.minutes ?? 60);
  const [dates, setDates] = useState([]);
  const [date, setDate] = useState('');
  const [slots, setSlots] = useState(null);
  const [loading, setLoading] = useState(false);
  const [slotErr, setSlotErr] = useState('');
  const [slot, setSlot] = useState('');
  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [usedLast, setUsedLast] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [lastBooking, setLastBooking] = useState('');

  // Dates are worked out in the browser so they match the visitor's actual "today".
  useEffect(() => {
    const d = upcomingDates(BOOK_AHEAD_DAYS);
    setDates(d);
    setDate(d[0]);
    try { setLastBooking(localStorage.getItem('as_last_booking') || ''); } catch {}
  }, []);

  const loadSlots = useCallback(async () => {
    if (!date) return;
    setLoading(true);
    setSlotErr('');
    try {
      const r = await fetch(`/api/availability?type=${type}&date=${date}&minutes=${minutes}&players=${players}`, { cache: 'no-store' });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setSlots(j.slots);
      setSlot((cur) => (j.slots.some((s) => s.iso === cur && s.state === 'free') ? cur : ''));
    } catch (e) {
      setSlots([]);
      setSlotErr(e.message || 'Could not load slots.');
    } finally {
      setLoading(false);
    }
  }, [type, date, minutes, players]);

  useEffect(() => { loadSlots(); }, [loadSlots]);

  function changeType(t) {
    setType(t);
    const max = Math.max(...playerOptions(t));
    setPlayers((p) => Math.min(p, max));
  }

  function applyLastSetup() {
    setType(last.type);
    setPlayers(last.players);
    setMinutes(last.minutes);
    setUsedLast(true);
  }

  const rupees = getPriceRupees(type, minutes, players);
  const chosen = slots?.find((s) => s.iso === slot);
  const phoneOk = /^[6-9]\d{9}$/.test(phone.replace(/[\s-]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, ''));
  const ready = Boolean(slot) && name.trim().length >= 2 && phoneOk && agreed;
  const visibleSlots = (slots || []).filter((s) => s.state !== 'past');
  const anyFree = visibleSlots.some((s) => s.state === 'free');
  const ends = chosen ? fmtTime(new Date(Date.parse(chosen.iso) + minutes * 60_000)) : '';

  const closedNow = status && !status.open;
  const step2 = Boolean(slot);
  const step3 = name.trim().length >= 2 && phoneOk;

  return (
    <div className="container book">
      <div className="bento">
        <section className="card tile hero">
          <span className={`pill${closedNow ? ' off' : ''}`}>
            <i />
            {closedNow
              ? `Closed now · opens ${status.opensLabel}`
              : `Open today · ${status?.hoursLabel ?? `${hourShort(HOURS.open)} – ${hourShort(HOURS.close)}`}`}
          </span>
          <h1>Your console is <span>waiting for you.</span></h1>
          <p>Pick a console and a time, pay online, then just walk in and play. No haggling, no waiting at the counter.</p>
          <div className="hero-actions">
            <a className="btn" href="#book">Book a slot</a>
            <Link className="btn ghost" href="/account">My bookings</Link>
          </div>
          <PadArt />
        </section>

        {status && <LiveFloor status={status} />}

        <section className="card tile book" id="book">
          <h2 className="tile-title">Book your slot</h2>
          <div className="steps" aria-hidden="true">
            <span className="done"><em>1</em>Setup</span>
            <span className={step2 ? 'done' : ''}><em>2</em>Day &amp; time</span>
            <span className={step3 ? 'done' : ''}><em>3</em>Your details</span>
          </div>

          {last && !usedLast && (
            <div className="notice again">
              <span>
                Last time: <b>{TYPE_LABELS[last.type]}</b> · {last.players} {last.players === 1 ? 'player' : 'players'} ·{' '}
                {durLabel(last.minutes)} · ₹{getPriceRupees(last.type, last.minutes, last.players)}
              </span>
              <button type="button" className="btn sm" onClick={applyLastSetup}>Use same setup</button>
            </div>
          )}
          {initial && (
            <div className="notice ok">Setup copied from your earlier booking. Just pick a day and time.</div>
          )}
          {lastBooking && (
            <div className="notice warn">
              You started a booking recently. <Link href={`/booking/${lastBooking}`}>Check my last booking</Link>
            </div>
          )}

          <div className="sec">
            <h3>Choose your setup</h3>
            <div className="grid three setup-grid">

              <div className="field">
                <label htmlFor="type">Console</label>
                <select id="type" value={type} onChange={(e) => changeType(e.target.value)}>
                  {CONSOLE_TYPES.map((t) => <option key={t} value={t}>{TYPE_LABELS[t]}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="players">Players</label>
                <select id="players" value={players} onChange={(e) => setPlayers(Number(e.target.value))}>
                  {playerOptions(type).map((n) => <option key={n} value={n}>{n} {n === 1 ? 'player' : 'players'}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="minutes">Duration</label>
                <select id="minutes" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
                  {DURATIONS.map((m) => (
                    <option key={m} value={m}>{durLabel(m)} · ₹{getPriceRupees(type, m, players)}</option>
                  ))}
                </select>
              </div>
            </div>
            <p className="hint muted small" style={{ marginTop: '.7rem', marginBottom: 0 }}>
              One controller per player. {TYPE_LABELS[type]} takes up to {Math.max(...playerOptions(type))} players.
            </p>
          </div>

          <div className="sec">
            <h3>Pick a day and time</h3>
            <div className="grid two">
              <div className="field">
                <label htmlFor="date">Day</label>
                <select id="date" value={date} onChange={(e) => setDate(e.target.value)}>
                  {dates.map((d, i) => (
                    <option key={d} value={d}>{i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : fmtDateString(d)}{i < 2 ? ` · ${fmtDateString(d)}` : ''}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="slot">Start time</label>
                <select
                  id="slot" value={slot} onChange={(e) => setSlot(e.target.value)}
                  disabled={!slots || !anyFree}
                  style={{ opacity: loading ? 0.65 : undefined }}
                >
                  <option value="">{!slots ? 'Loading…' : anyFree ? 'Choose a time' : 'No time left'}</option>
                  {visibleSlots.map((s) => (
                    <option key={s.iso} value={s.iso} disabled={s.state !== 'free'}>
                      {s.label}{s.state === 'full' ? ' · full' : s.free === 1 ? ' · last one' : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {slotErr && <div className="notice bad" style={{ marginTop: '.9rem', marginBottom: 0 }}>{slotErr}</div>}
            {slots && !anyFree && !loading && !slotErr && (
              <div className="notice warn" style={{ marginTop: '.9rem', marginBottom: 0 }}>
                Nothing is free for this day and duration. Try another day or a shorter time.
              </div>
            )}
          </div>

          <div className="sec">
            <h3>Your details</h3>
            <div className="grid two">
              <div className="field">
                <label htmlFor="name">Name</label>
                <input id="name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={60} placeholder="Your name" />
              </div>
              <div className="field">
                <label htmlFor="phone">Mobile number</label>
                <input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="numeric" autoComplete="tel" placeholder="10-digit number" maxLength={16} />
              </div>
            </div>
          </div>

          <div className="info-tiles">
            <div><b>Smart seating</b><span>We pick the best console for your group size automatically.</span></div>
            <div><b>Cancel early, get refunded</b><span>Full refund if you cancel at least 2 hours before it starts. Call the shop to cancel.</span></div>
          </div>
        </section>

        <aside className="card tile sum">
          <div className="label">Total to pay</div>
          <div className="amount">₹{rupees}</div>

          <div className="sum-rows">
            <div className="row"><span>Console</span><span>{TYPE_LABELS[type]}</span></div>
            <div className="row"><span>Players</span><span>{players}</span></div>
            <div className="row"><span>Duration</span><span>{durLabel(minutes)}</span></div>
            <div className="row">
              <span>When</span>
              <span>{chosen ? `${fmtDateString(date)}, ${chosen.label} – ${ends}` : 'Choose a time'}</span>
            </div>
          </div>

          <div className="notice warn">
            <label className="check">
              <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
              <span>
                I understand this slot is <b>prepaid and non-refundable for unused time</b>. If I play less than I
                booked, no money is returned. I accept the{' '}
                <Link href="/refund-policy" target="_blank">refund policy</Link> and{' '}
                <Link href="/terms" target="_blank">terms</Link>.
              </span>
            </label>
          </div>

          <PayButton
            ready={ready}
            rupees={rupees}
            booking={{ type, players, minutes, start: slot, name: name.trim(), phone, agreedToTerms: agreed }}
            onSuccess={(id) => router.push(`/booking/${id}`)}
            onFailure={loadSlots}
          />
          <p className="note">
            Held for {HOLD_MINUTES} minutes while you pay · UPI, cards, netbanking. Need help? Call {SHOP.phone}.
          </p>
        </aside>

        <div className="stats-row">
          <div className="card stat-tile"><b>{CONSOLES.length}</b><small>Consoles</small></div>
          <div className="card stat-tile"><b>{CONSOLES.reduce((n, c) => n + c.controllers, 0)}</b><small>Controllers</small></div>
          <div className="card stat-tile"><b>{BOOK_AHEAD_DAYS} days</b><small>Book ahead</small></div>
        </div>
      </div>
    </div>
  );
}
