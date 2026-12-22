import { createClient } from '@libsql/client';
import fs from 'node:fs';
import path from 'node:path';
import { CONSOLES } from './config.js';

// SQLite database through libSQL.
//  - No settings: a file at data/gaminghub.db is created automatically (zero setup).
//  - TURSO_DATABASE_URL + TURSO_AUTH_TOKEN: the same code runs on a free hosted copy (needed on Vercel).

const ACTIVE = "('pending','confirmed','checked_in')";
const overlap = (excludeSelf) => `EXISTS (
  SELECT 1 FROM bookings b
  WHERE ${excludeSelf ? 'b.id <> NEW.id AND ' : ''}b.console_id = NEW.console_id
    AND b.status IN ${ACTIVE}
    AND b.start_at < NEW.end_at AND b.end_at > NEW.start_at)`;

// Times are stored as ISO-8601 UTC text (2026-12-25T04:30:00.000Z), which sorts correctly as text.
const SCHEMA = [
  // Customer accounts (email + password). The password is stored only as a salted scrypt hash.
  `CREATE TABLE IF NOT EXISTS users (
     id            TEXT PRIMARY KEY,
     email         TEXT NOT NULL UNIQUE,
     name          TEXT NOT NULL,
     phone         TEXT NOT NULL DEFAULT '',
     pass_hash     TEXT NOT NULL,
     blocked       INTEGER NOT NULL DEFAULT 0,
     created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
     last_login_at TEXT
   )`,
  // One-time "forgot password" links. Only a hash of the link token is stored.
  `CREATE TABLE IF NOT EXISTS password_resets (
     token_hash TEXT PRIMARY KEY,
     user_id    TEXT NOT NULL REFERENCES users(id),
     expires_at TEXT NOT NULL,
     used_at    TEXT
   )`,
  `CREATE TABLE IF NOT EXISTS consoles (
     id          INTEGER PRIMARY KEY AUTOINCREMENT,
     name        TEXT NOT NULL UNIQUE,
     type        TEXT NOT NULL CHECK (type IN ('PS2','PS4')),
     controllers INTEGER NOT NULL CHECK (controllers BETWEEN 1 AND 8),
     active      INTEGER NOT NULL DEFAULT 1
   )`,
  `CREATE TABLE IF NOT EXISTS bookings (
     id                  TEXT PRIMARY KEY,
     user_id             TEXT REFERENCES users(id),
     console_id          INTEGER NOT NULL REFERENCES consoles(id),
     customer_name       TEXT NOT NULL DEFAULT 'Walk-in',
     customer_phone      TEXT NOT NULL DEFAULT '',
     players             INTEGER NOT NULL CHECK (players BETWEEN 1 AND 8),
     minutes             INTEGER NOT NULL CHECK (minutes BETWEEN 30 AND 480),
     start_at            TEXT NOT NULL,
     end_at              TEXT NOT NULL,
     amount_paise        INTEGER NOT NULL CHECK (amount_paise >= 0),
     extension_paise     INTEGER NOT NULL DEFAULT 0 CHECK (extension_paise >= 0),
     status              TEXT NOT NULL DEFAULT 'pending' CHECK (status IN
                         ('pending','confirmed','checked_in','expired','no_show','cancelled','needs_refund','refunded')),
     source              TEXT NOT NULL DEFAULT 'online' CHECK (source IN ('online','walkin')),
     payment_method      TEXT NOT NULL DEFAULT 'online' CHECK (payment_method IN ('online','cash','upi_qr')),
     razorpay_order_id   TEXT UNIQUE,
     razorpay_payment_id TEXT,
     hold_expires_at     TEXT,
     agreed_terms_at     TEXT,
     checked_in_at       TEXT,
     created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
     CHECK (end_at > start_at)
   )`,
  `CREATE INDEX IF NOT EXISTS bookings_console_idx ON bookings (console_id, start_at)`,
  `CREATE INDEX IF NOT EXISTS bookings_start_idx ON bookings (start_at)`,
  `CREATE INDEX IF NOT EXISTS bookings_status_idx ON bookings (status, hold_expires_at)`,

  // The database itself refuses two active bookings that overlap on the same console,
  // even if two customers press "Pay" at the same instant (SQLite runs one write at a time).
  `CREATE TRIGGER IF NOT EXISTS bookings_no_overlap_ins BEFORE INSERT ON bookings
   WHEN NEW.status IN ${ACTIVE}
   BEGIN SELECT RAISE(ABORT, 'SLOT_TAKEN') WHERE ${overlap(false)}; END`,
  `CREATE TRIGGER IF NOT EXISTS bookings_no_overlap_upd BEFORE UPDATE ON bookings
   WHEN NEW.status IN ${ACTIVE}
   BEGIN SELECT RAISE(ABORT, 'SLOT_TAKEN') WHERE ${overlap(true)}; END`,

  // One controller per player: a booking can never have more players than the console has controllers.
  `CREATE TRIGGER IF NOT EXISTS bookings_capacity_ins BEFORE INSERT ON bookings
   BEGIN SELECT RAISE(ABORT, 'TOO_MANY_PLAYERS')
     WHERE NEW.players > (SELECT controllers FROM consoles WHERE id = NEW.console_id); END`,
  `CREATE TRIGGER IF NOT EXISTS bookings_capacity_upd BEFORE UPDATE OF players, console_id ON bookings
   BEGIN SELECT RAISE(ABORT, 'TOO_MANY_PLAYERS')
     WHERE NEW.players > (SELECT controllers FROM consoles WHERE id = NEW.console_id); END`,
];

// Created after migrate(), because an older database file may not have bookings.user_id yet.
const AFTER_MIGRATE = [
  `CREATE INDEX IF NOT EXISTS bookings_user_idx ON bookings (user_id, start_at)`,
];

// Bring a database file made by an earlier version up to date.
async function migrate(client) {
  const cols = (await client.execute('PRAGMA table_info(bookings)')).rows.map((r) => r.name);
  if (!cols.includes('user_id')) await client.execute('ALTER TABLE bookings ADD COLUMN user_id TEXT REFERENCES users(id)');
}

function makeClient() {
  const authToken = process.env.TURSO_AUTH_TOKEN || undefined;
  let url = process.env.TURSO_DATABASE_URL;
  if (!url) {
    if (process.env.VERCEL) {
      throw new Error(
        'This site is running on Vercel, which cannot keep a database file. ' +
        'Create a free Turso database and set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN (see README).'
      );
    }
    const file = process.env.DB_FILE || 'data/gaminghub.db';
    fs.mkdirSync(/* turbopackIgnore: true */ path.dirname(file), { recursive: true });
    url = `file:${file}`;
  }
  return createClient({ url, authToken });
}

// Make the consoles table match the CONSOLES list in lib/config.js.
async function syncConsoles(client) {
  const stmts = CONSOLES.map((c) => ({
    sql: `INSERT INTO consoles (name, type, controllers, active) VALUES (?, ?, ?, 1)
          ON CONFLICT(name) DO UPDATE SET type = excluded.type, controllers = excluded.controllers, active = 1`,
    args: [c.name, c.type, c.controllers],
  }));
  const names = CONSOLES.map((c) => c.name);
  stmts.push({
    sql: `UPDATE consoles SET active = 0 WHERE name NOT IN (${names.map(() => '?').join(',')})`,
    args: names,
  });
  await client.batch(stmts, 'write');
}

export function getDb() {
  const g = globalThis;
  if (!g.__asGamingDb) {
    g.__asGamingDb = (async () => {
      const client = makeClient();
      await client.batch(SCHEMA, 'write');
      await migrate(client);
      await client.batch(AFTER_MIGRATE, 'write');
      await syncConsoles(client);
      return client;
    })();
    g.__asGamingDb.catch(() => { g.__asGamingDb = undefined; }); // retry on next request
  }
  return g.__asGamingDb;
}

/** SELECT -> array of plain objects */
export async function query(sql, args = []) {
  const r = await (await getDb()).execute({ sql, args });
  return r.rows.map((row) => ({ ...row }));
}

/** INSERT / UPDATE / DELETE -> { rowsAffected } */
export async function run(sql, args = []) {
  const r = await (await getDb()).execute({ sql, args });
  return { rowsAffected: r.rowsAffected };
}

export const isSlotTaken = (e) => /SLOT_TAKEN/.test(String(e?.message ?? e));
export const nowIso = () => new Date().toISOString();
