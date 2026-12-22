// Small input checks shared by the booking and account code. No imports, safe in the browser too.

/** "+91 98765-43210" -> "9876543210" */
export const cleanPhone = (s) =>
  String(s ?? '').replace(/[\s-]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, '');
export const isPhone = (p) => /^[6-9]\d{9}$/.test(p);

export const cleanEmail = (s) => String(s ?? '').trim().toLowerCase();
export const isEmail = (e) => e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

export const cleanName = (s) => String(s ?? '').trim().replace(/\s+/g, ' ');
export const isName = (n) => n.length >= 2 && n.length <= 60;

/** Returns a message if the password is not acceptable, or '' if it is fine. */
export function passwordProblem(p) {
  if (typeof p !== 'string' || !p) return 'Enter a password.';
  if (p.length < 8) return 'Password must be at least 8 characters.';
  if (p.length > 200) return 'Password is too long.';
  return '';
}
