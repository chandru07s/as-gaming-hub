'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import PayButton from './PayButton';
import { Gamepad, Bolt, Shield, Clock } from './Icons';
import { CONSOLE_TYPES, TYPE_LABELS, DURATIONS, BOOK_AHEAD_DAYS, HOLD_MINUTES, SHOP } from '@/lib/config';
import { getPriceRupees, playerOptions } from '@/lib/pricing';
import { upcomingDates, fmtDateString, fmtTime } from '@/lib/time';

const durLabel = (m) => (m === 30 ? '30 minutes' : m === 60 ? '1 hour' : m === 90 ? '1½ hours' : '2 hours');

export default function BookingFlow() {
  const router = useRouter();
  const [type, setType] = useState('PS4');
  const [players, setPlayers] = useState(2);
  const [minutes, setMinutes] = useState(60);
  const [dates, setDates] = useState([]);
  const [date, setDate] = useState('');
  const [slots, setSlots] = useState(null);
  const [loading, setLoading] = useState(false);
  const [slotErr, setSlotErr] = useState('');
  const [slot, setSlot] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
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

  const rupees = getPriceRupees(type, minutes, players);
  const chosen = slots?.find((s) => s.iso === slot);
  const phoneOk = /^[6-9]\d{9}$/.test(phone.replace(/[\s-]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, ''));
  const ready = Boolean(slot) && name.trim().length >= 2 && phoneOk && agreed;
  const visibleSlots = (slots || []).filter((s) => s.state !== 'past');
  const anyFree = visibleSlots.some((s) => s.state === 'free');
  const ends = chosen ? fmtTime(new Date(Date.parse(chosen.iso) + minutes * 60_000)) : '';

  return (
    <div className="container book">
      <section className="hero">
        <svg className="pad-art" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="0.6" aria-hidden="true">
          <path d="M6.5 8h11a4.5 4.5 0 0 1 4.4 3.6l.9 4.6a2.6 2.6 0 0 1-4.5 2.2L16.5 16h-9l-1.8 2.4a2.6 2.6 0 0 1-4.5-2.2l.9-4.6A4.5 4.5 0 0 1 6.5 8Z" />
          <path d="M8 10.5v3M6.5 12h3" /><circle cx="15.5" cy="11" r=".7" /><circle cx="17.5" cy="13" r=".7" />
        </svg>
        <span className="eyebrow"><Gamepad size={14} /> Slot booking</span>
        <h1>Lock your game time.</h1>
        <p>Choose your console, pick a time, pay online. Your console is waiting when you arrive.</p>
        <div className="feature-row">
          <span className="feature"><Bolt size={15} /> Prepaid slots</span>
          <span className="feature"><Shield size={15} /> Secure UPI &amp; cards</span>
          <span className="feature"><Clock size={15} /> Live availability</span>
        </div>
      </section>

      {lastBooking && (
        <div className="notice warn">
          You started a booking recently. <Link href={`/booking/${lastBooking}`}>Check my last booking</Link>
        </div>
      )}

      <div className="book-layout">
        <div>
          <section className="card">
            <div className="card-title"><span className="step-no">01</span><h2>Choose your setup</h2></div>
            <div className="grid three">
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
          </section>

          <section className="card">
            <div className="card-title"><span className="step-no">02</span><h2>Pick a day and time</h2></div>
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
          </section>

          <section className="card">
            <div className="card-title"><span className="step-no">03</span><h2>Your details</h2></div>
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
          </section>
        </div>

        <aside className="aside">
          <div className="price-card">
            <div className="label">Total to pay</div>
            <div className="amount">₹{rupees}</div>

            <div className="sum">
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
            <p className="muted small" style={{ margin: '.8rem 0 0' }}>
              Your slot is held for {HOLD_MINUTES} minutes while you pay. Need help? Call {SHOP.phone}.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
