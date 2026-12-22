// All shop times are Indian Standard Time (UTC+05:30, no daylight saving).
const IST_MS = 330 * 60_000;
const TZ = 'Asia/Kolkata';

const pad = (n) => String(n).padStart(2, '0');

/** 'YYYY-MM-DD' of the given moment in IST */
export function istDateString(date = new Date()) {
  const d = new Date(date.getTime() + IST_MS);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function isValidDateString(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(`${s}T00:00:00+05:30`));
}

/** The moment `hh:mm` IST on date string `s` */
export function istMoment(s, hh, mm = 0) {
  return new Date(`${s}T${pad(hh)}:${pad(mm)}:00+05:30`);
}

/** Add whole days to a date string */
export function addDays(s, n) {
  const d = new Date(`${s}T12:00:00+05:30`);
  d.setUTCDate(d.getUTCDate() + n);
  return istDateString(d);
}

export function upcomingDates(n, from = new Date()) {
  const today = istDateString(from);
  return Array.from({ length: n }, (_, i) => addDays(today, i));
}

export function fmtTime(date) {
  return new Date(date).toLocaleTimeString('en-IN', {
    timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true,
  });
}

export function fmtDate(date) {
  return new Date(date).toLocaleDateString('en-IN', {
    timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short',
  });
}

export function fmtDateLong(date) {
  return new Date(date).toLocaleDateString('en-IN', {
    timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });
}

export function fmtDateString(s) {
  return fmtDate(istMoment(s, 12));
}

export function rupees(paise) {
  return '₹' + (paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 });
}
