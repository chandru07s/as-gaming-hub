import { CONSOLES } from './config.js';

// Price lists from the A & S Gaming Hub boards. Rupees, index 0 = 1 player, index 1 = 2 players ...
// Prices are ALWAYS calculated on the server. Never trust a price sent from the browser.
//
// !! The printed boards only go up to 4 players. The 5th-player prices for PS2 below are
// !! PLACEHOLDERS (the boards' pattern continued). The owner must confirm or change them.
export const PRICES = {
  PS2: {
    30: [59, 99, 149, 199, 249],
    60: [99, 169, 229, 279, 329],
    90: [139, 229, 299, 369, 439],
    120: [179, 299, 409, 509, 609],
  },
  PS4: {
    30: [89, 149, 200, 250],
    60: [149, 249, 325, 400],
    90: [209, 349, 475, 575],
    120: [269, 449, 600, 750],
  },
};

/** Most controllers on any console of this type (from the CONSOLES list). */
export function maxControllers(type) {
  return Math.max(0, ...CONSOLES.filter((c) => c.type === type).map((c) => c.controllers));
}

/** Player counts a customer can choose for this console type: 1 .. (controllers, but only as far as prices exist). */
export function playerOptions(type) {
  const priced = PRICES[type]?.[30]?.length ?? 0;
  const n = Math.min(maxControllers(type), priced);
  return Array.from({ length: n }, (_, i) => i + 1);
}

export function getPriceRupees(type, minutes, players) {
  const row = PRICES[type]?.[minutes];
  if (!row || !Number.isInteger(players) || players < 1 || players > row.length) return null;
  return row[players - 1];
}

/**
 * Price of adding 30 more minutes to a running session.
 * Charged at the normal 30-minute rate (the 1h/2h plans are cheaper per minute,
 * so extending is deliberately not a way to get the discount).
 */
export function getExtendRupees(type, players) {
  return getPriceRupees(type, 30, players);
}
