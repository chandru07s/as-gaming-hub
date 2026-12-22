// Everything the owner may want to change lives here. No secrets in this file.

export const SHOP = {
  name: 'A & S Gaming Hub',
  tagline: 'Play More. Save More. Win More.',
  phone: '+91 00000 00000', // TODO: owner's phone number
  whatsapp: '910000000000', // TODO: WhatsApp number with country code, digits only
  address: 'TODO: shop address, town, district, PIN', // TODO
  email: '', // optional
};

// The physical consoles. Each controller = one player, so `controllers` is the most
// players that console can take. Edit this list to add or change consoles; the database
// follows it automatically the next time the site starts (a console removed from here is
// switched off, its old bookings are kept).
export const CONSOLES = [
  { name: 'PS4 #1', type: 'PS4', controllers: 4 },
  { name: 'PS4 #2', type: 'PS4', controllers: 4 },
  { name: 'PS2 #1', type: 'PS2', controllers: 5 },
  { name: 'PS2 #2', type: 'PS2', controllers: 2 },
];

export const CONSOLE_TYPES = ['PS4', 'PS2'];
export const TYPE_LABELS = { PS4: 'PlayStation 4', PS2: 'PlayStation 2' };
export const DURATIONS = [30, 60, 90, 120];

// Opening hours in Indian time (24 h clock). Last booking must END by `close`.
export const HOURS = { open: 10, close: 22 };

export const SLOT_STEP_MIN = 30; // booking start times are every 30 minutes
export const MIN_LEAD_MIN = 10; // cannot book a slot starting sooner than this
export const BOOK_AHEAD_DAYS = 7; // how many days ahead customers can book
export const HOLD_MINUTES = 10; // slot is held this long while the customer pays
export const LATE_GRACE_MIN = 15; // dashboard flags a group this many minutes late
export const CANCEL_BEFORE_HOURS = 2; // refund policy: cancel at least this early for a full refund
export const EXTEND_STEP_MIN = 30; // "Extend" button adds this much time

export const ACTIVE_STATUSES = ['pending', 'confirmed', 'checked_in'];
