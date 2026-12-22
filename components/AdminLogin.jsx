'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function AdminLogin({ demoPassword }) {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      const r = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      router.refresh();
    } catch (e2) {
      setErr(e2.message || 'Login failed');
      setBusy(false);
    }
  }

  return (
    <form className="card" style={{ maxWidth: 400, margin: '2.5rem auto' }} onSubmit={submit}>
      <h1>Staff login</h1>
      <div className="field">
        <label htmlFor="pw">Password</label>
        <input id="pw" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus autoComplete="current-password" />
      </div>
      {demoPassword && (
        <div className="notice warn">Demo mode: the password is <b>{demoPassword}</b></div>
      )}
      {err && <div className="notice bad">{err}</div>}
      <button className="btn block" disabled={busy || !password}>{busy ? 'Checking…' : 'Log in'}</button>
    </form>
  );
}
