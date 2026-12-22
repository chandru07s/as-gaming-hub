'use client';
import { useState } from 'react';

async function post(url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || 'Something went wrong.');
  return j;
}

export default function AccountForms({ user }) {
  const [p, setP] = useState({ name: user.name, phone: user.phone });
  const [pm, setPm] = useState(null); // { ok, text }
  const [pb, setPb] = useState(false);
  const [w, setW] = useState({ current: '', next: '' });
  const [wm, setWm] = useState(null);
  const [wb, setWb] = useState(false);

  async function saveProfile(e) {
    e.preventDefault();
    setPb(true); setPm(null);
    try { await post('/api/account/profile', p); setPm({ ok: true, text: 'Saved.' }); }
    catch (e2) { setPm({ ok: false, text: e2.message }); }
    setPb(false);
  }
  async function savePassword(e) {
    e.preventDefault();
    setWb(true); setWm(null);
    try {
      await post('/api/account/password', w);
      setW({ current: '', next: '' });
      setWm({ ok: true, text: 'Password changed.' });
    } catch (e2) { setWm({ ok: false, text: e2.message }); }
    setWb(false);
  }

  return (
    <div className="grid two" style={{ alignItems: 'start' }}>
      <form className="card" onSubmit={saveProfile}>
        <div className="card-title"><h2>Your details</h2></div>
        <div className="field"><label>Email</label><input value={user.email} disabled /></div>
        <div className="field"><label htmlFor="pn">Name</label>
          <input id="pn" value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} maxLength={60} /></div>
        <div className="field"><label htmlFor="pp">Mobile number</label>
          <input id="pp" value={p.phone} onChange={(e) => setP({ ...p, phone: e.target.value })} inputMode="numeric" maxLength={16} /></div>
        {pm && <div className={`notice ${pm.ok ? 'ok' : 'bad'}`}>{pm.text}</div>}
        <button className="btn" disabled={pb}>{pb ? 'Saving…' : 'Save details'}</button>
      </form>

      <form className="card" onSubmit={savePassword}>
        <div className="card-title"><h2>Change password</h2></div>
        <div className="field"><label htmlFor="cp">Current password</label>
          <input id="cp" type="password" value={w.current} onChange={(e) => setW({ ...w, current: e.target.value })} autoComplete="current-password" /></div>
        <div className="field"><label htmlFor="np">New password</label>
          <input id="np" type="password" value={w.next} onChange={(e) => setW({ ...w, next: e.target.value })} autoComplete="new-password" placeholder="At least 8 characters" /></div>
        {wm && <div className={`notice ${wm.ok ? 'ok' : 'bad'}`}>{wm.text}</div>}
        <button className="btn" disabled={wb || !w.current || !w.next}>{wb ? 'Saving…' : 'Change password'}</button>
      </form>
    </div>
  );
}
