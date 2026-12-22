// Demo mode = no real Razorpay keys. Payments are simulated and the admin login has a
// built-in demo password, so the whole site can be tried without any account.
// It is impossible to be in demo mode with live keys (rzp_live_...).
export function isDemoMode() {
  const key = process.env.RAZORPAY_KEY_ID || '';
  if (key.startsWith('rzp_live_')) return false;
  return !key || key.includes('placeholder') || process.env.DEMO_MODE === 'true';
}

export const DEMO_ADMIN_PASSWORD = 'admin123';
