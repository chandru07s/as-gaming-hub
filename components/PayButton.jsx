'use client';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { SHOP } from '@/lib/config';

function loadCheckoutScript() {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

const LAST_KEY = 'as_last_booking';

// booking = { type, players, minutes, start, name, phone, agreedToTerms }
export default function PayButton({ booking, ready, rupees, onSuccess, onFailure }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [demo, setDemo] = useState(null); // { bookingId } while the fake payment window is open
  const [demoBusy, setDemoBusy] = useState(false);

  async function pay() {
    setBusy(true);
    setMsg('');
    try {
      const res = await fetch('/api/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(booking),
      });
      const order = await res.json();
      if (res.status === 401) {
        window.location.assign('/login?next=/'); // login expired: sign in again, then book
        return;
      }
      if (!res.ok) {
        onFailure?.();
        throw new Error(order.error || 'Could not start payment.');
      }

      // Remember it, in case the phone switches to a UPI app and the page reloads.
      try { localStorage.setItem(LAST_KEY, order.bookingId); } catch {}

      // Demo mode (no real Razorpay keys): show a practice payment window.
      if (order.demo) {
        setDemo({ bookingId: order.bookingId });
        setBusy(false);
        return;
      }

      if (!(await loadCheckoutScript())) throw new Error('Could not load the payment page. Check your internet and try again.');

      const rzp = new window.Razorpay({
        key: order.keyId,
        order_id: order.orderId,
        amount: order.amount,
        currency: 'INR',
        name: SHOP.name,
        description: `${booking.type} · ${booking.players} player(s) · ${booking.minutes} min`,
        prefill: { name: booking.name, contact: booking.phone },
        theme: { color: '#4f7cff' },
        handler: async (response) => {
          try {
            const v = await fetch('/api/verify-payment', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(response),
            });
            const data = await v.json();
            if (v.ok) {
              try { localStorage.removeItem(LAST_KEY); } catch {}
              onSuccess?.(data.bookingId);
              return;
            }
            setMsg(data.error || 'Payment received, but we could not confirm the slot. Please call the shop.');
          } catch {
            setMsg('Payment received, but the network dropped. Open "Check my last booking" or call the shop.');
          }
          setBusy(false);
        },
        modal: { ondismiss: () => { setBusy(false); onFailure?.(); } },
      });
      rzp.on('payment.failed', (r) => {
        setMsg(r.error?.description || 'Payment failed. Please try again.');
        setBusy(false);
      });
      rzp.open();
    } catch (e) {
      setMsg(e.message);
      setBusy(false);
    }
  }

  async function demoPay() {
    setDemoBusy(true);
    try {
      const r = await fetch('/api/demo-pay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bookingId: demo.bookingId }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Payment failed');
      try { localStorage.removeItem(LAST_KEY); } catch {}
      setDemo(null);
      onSuccess?.(j.bookingId);
    } catch (e) {
      setDemo(null);
      setMsg(e.message);
      onFailure?.();
    } finally {
      setDemoBusy(false);
    }
  }

  function demoCancel() {
    setDemo(null);
    onFailure?.();
  }

  return (
    <div>
      <div className="pay-glow">
        <button className="btn block" onClick={pay} disabled={busy || !ready}>
          {busy ? 'Please wait…' : `Pay ₹${rupees} & lock my slot`}
        </button>
      </div>
      {msg && <div className="notice bad" style={{ marginTop: '.75rem' }}>{msg}</div>}

      {demo && typeof document !== 'undefined' && createPortal(
        <div className="modal-back" role="dialog" aria-modal="true" aria-label="Demo payment">
          <div className="modal">
            <span className="badge violet">DEMO PAYMENT</span>
            <h2 style={{ marginTop: '.7rem' }}>Pay ₹{rupees}</h2>
            <p className="muted">
              This is a practice payment window. No real money is charged. On the live site this is replaced by
              Razorpay (UPI, cards, netbanking).
            </p>
            <button className="btn block" onClick={demoPay} disabled={demoBusy} style={{ marginBottom: '.6rem' }}>
              {demoBusy ? 'Processing…' : `Pay ₹${rupees} (demo)`}
            </button>
            <button className="btn ghost block" onClick={demoCancel} disabled={demoBusy}>Cancel</button>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
