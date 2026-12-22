'use client';
import { useState } from 'react';
import Link from 'next/link';

// Only allow going back to a page on this site.
const safeNext = (n) => (typeof n === 'string' && n.startsWith('/') && !n.startsWith('//') ? n : '/');

const TEXT = {
  login: { title: 'Log in', sub: 'Log in to book a slot and see your bookings.', btn: 'Log in', url: '/api/auth/login' },
  signup: { title: 'Create your account', sub: 'One account for all your bookings. Takes 30 seconds.', btn: 'Create account', url: '/api/auth/signup' },
  forgot: { title: 'Forgot your password?', sub: 'Enter your email and we will send you a link to choose a new one.', btn: 'Send reset link', url: '/api/auth/forgot' },
  reset: { title: 'Choose a new password', sub: 'Use at least 8 characters.', btn: 'Save new password', url: '/api/auth/reset' },
};

export default function AuthForm({ mode, next = '/', token = '' }) {
  const t = TEXT[mode];
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '', password2: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(null);
  const set = (k) => (e) => setF((o) => ({ ...o, [k]: e.target.value }));
  const nextQ = next && next !== '/' ? `?next=${encodeURIComponent(next)}` : '';

  async function submit(e) {
    e.preventDefault();
    setErr('');
    if (mode === 'reset' && f.password !== f.password2) return setErr('The two passwords do not match.');
    setBusy(true);
    const body =
      mode === 'login' ? { email: f.email, password: f.password }
      : mode === 'signup' ? { name: f.name, email: f.email, phone: f.phone, password: f.password }
      : mode === 'forgot' ? { email: f.email }
      : { token, password: f.password };
    try {
      const r = await fetch(t.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Something went wrong.');
      if (mode === 'login' || mode === 'signup') {
        window.location.assign(safeNext(next)); // full reload so the menu shows the logged-in state
        return;
      }
      setDone(j);
    } catch (e2) {
      setErr(e2.message || 'Something went wrong.');
    }
    setBusy(false);
  }

  if (done) {
    return (
      <div className="card auth-card">
        <h1>{mode === 'reset' ? 'Password changed' : 'Check your email'}</h1>
        {mode === 'reset' ? (
          <>
            <div className="notice ok">Your password has been changed. You can log in now.</div>
            <Link className="btn block" href="/login">Log in</Link>
          </>
        ) : done.sent ? (
          <p className="muted">If there is an account for that email, we have sent a link to choose a new password. It works once and expires in 30 minutes. Check your spam folder too.</p>
        ) : 'demoLink' in done ? (
          <div className="notice warn">
            <b>Demo mode:</b> email is not set up, so here is the link instead.{' '}
            {done.demoLink ? <Link href={done.demoLink.replace(/^https?:\/\/[^/]+/, '')}>Choose a new password</Link> : 'There is no account with that email.'}
          </div>
        ) : (
          <div className="notice warn">Email is not set up on this site yet. Please ask the shop to reset your password.</div>
        )}
        <p className="muted small"><Link href="/login">Back to log in</Link></p>
      </div>
    );
  }

  return (
    <form className="card auth-card" onSubmit={submit} noValidate>
      <h1>{t.title}</h1>
      <p className="muted">{t.sub}</p>

      {mode === 'signup' && (
        <div className="field">
          <label htmlFor="name">Name</label>
          <input id="name" value={f.name} onChange={set('name')} autoComplete="name" maxLength={60} placeholder="Your name" />
        </div>
      )}
      {mode !== 'reset' && (
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" type="email" value={f.email} onChange={set('email')} autoComplete="email" placeholder="you@example.com" autoFocus={mode !== 'signup'} />
        </div>
      )}
      {mode === 'signup' && (
        <div className="field">
          <label htmlFor="phone">Mobile number</label>
          <input id="phone" value={f.phone} onChange={set('phone')} inputMode="numeric" autoComplete="tel" placeholder="10-digit number" maxLength={16} />
        </div>
      )}
      {mode !== 'forgot' && (
        <div className="field">
          <label htmlFor="password">{mode === 'reset' ? 'New password' : 'Password'}</label>
          <input id="password" type="password" value={f.password} onChange={set('password')}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            placeholder={mode === 'login' ? 'Your password' : 'At least 8 characters'} autoFocus={mode === 'reset'} />
        </div>
      )}
      {mode === 'reset' && (
        <div className="field">
          <label htmlFor="password2">Repeat new password</label>
          <input id="password2" type="password" value={f.password2} onChange={set('password2')} autoComplete="new-password" />
        </div>
      )}

      {err && <div className="notice bad">{err}</div>}
      <button className="btn block" disabled={busy}>{busy ? 'Please wait…' : t.btn}</button>

      <div className="auth-links">
        {mode === 'login' && (<>
          <Link href="/forgot">Forgot password?</Link>
          <span>New here? <Link href={`/signup${nextQ}`}>Create an account</Link></span>
        </>)}
        {mode === 'signup' && <span>Already have an account? <Link href={`/login${nextQ}`}>Log in</Link></span>}
        {mode === 'forgot' && <Link href="/login">Back to log in</Link>}
      </div>
    </form>
  );
}
