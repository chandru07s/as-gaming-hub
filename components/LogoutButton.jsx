'use client';
import { useState } from 'react';

export default function LogoutButton() {
  const [busy, setBusy] = useState(false);
  async function logout() {
    setBusy(true);
    try { await fetch('/api/auth/logout', { method: 'POST' }); } catch {}
    window.location.assign('/login');
  }
  return <button type="button" className="nav-btn" onClick={logout} disabled={busy}>Log out</button>;
}
