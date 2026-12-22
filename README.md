# A & S Gaming Hub – prepaid slot booking

Customers pick a console, players, time and **pay online first**. The slot is theirs only after payment, so nobody can book an hour and pay for half. Staff get a simple dashboard to check people in, extend sessions, add walk-ins and refund.

You do **not** need any account or key to try it. Without keys the site runs in **demo mode**: payments are fake, the database is a file on your computer, and the staff password is `admin123`.

---

## 1. Try it on your computer (2 minutes)

1. Install **Node.js 20 or newer** (the LTS version) from nodejs.org.
2. Open the project folder, click the address bar, type `cmd` and press Enter. Use **Command Prompt**, not PowerShell, to avoid the "running scripts is disabled" error.
3. Run:

   ```
   npm install
   npm run dev
   ```

   (Use `npm install`, not `npm ci`.)
4. Open **http://localhost:3000**
   - Book a slot. In demo mode a fake payment window opens: press **Pay (demo)**.
   - Staff dashboard: **http://localhost:3000/admin**, password `admin123`.

The yellow "DEMO MODE" bar at the top tells you payments are not real. It disappears once real Razorpay keys are added.

All bookings are saved in `data/gaminghub.db`. To start fresh, stop the site and delete the `data` folder.

---

## 2. Send it to your friend to look at

**Easiest (your computer must stay on while they look):**

```
npm run build
npm start
```

In a second Command Prompt window:

```
npx localtunnel --port 3000
```

It prints a public `https://….loca.lt` link. Send that link to your friend. (First visit may ask for a "tunnel password": it is your public IP, shown at loca.lt/mytunnelpassword.) Only the demo is shared this way. Nobody can be charged.

**On Render (free, no need to keep your computer on):** for showing the demo only.

1. Put the project on GitHub (upload the unzipped files to a new repository).
2. On render.com choose **New → Blueprint**, pick the repository, and approve. The file `render.yaml` fills in every setting. (Or **New → Web Service** with build command `npm install && npm run build`, start command `npm start`, instance type Free, and environment variable `NODE_VERSION` = `22`.)
3. Do **not** add Razorpay or admin variables. The site then stays in demo mode (staff password `admin123`).
4. Send the `https://….onrender.com` link to your friend.

Render's free plan goes to sleep after 15 minutes without visitors (the next visit takes up to a minute to load) and **forgets all bookings** whenever it sleeps, restarts or redeploys. That is fine for a demo and not for the real shop.

**The real launch** needs stable hosting. Options are a free Turso database with Vercel or Render (section 4), or a paid Render instance with a persistent disk (set `DB_FILE=/var/data/gaminghub.db`).

---

## 3. Things the owner must fill in before going live

Open `lib/config.js`:

| What | Where |
| --- | --- |
| Shop phone, WhatsApp number, address, email | `SHOP` |
| Consoles and controller counts | `CONSOLES` (currently PS4 #1 = 4, PS4 #2 = 4, PS2 #1 = 5, PS2 #2 = 2; **one controller = one player**) |
| Opening and closing hours (assumed 10:00 to 22:00) | `HOURS` |
| How many days ahead people can book, hold time, late grace, cancel window | the constants below `HOURS` |

Open `lib/pricing.js`:

- PS4 and PS2 prices for 1 to 4 players are taken from the price boards.
- **PS2 with 5 players is not on the boards. The values (30 min ₹249, 60 min ₹329, 90 min ₹439, 120 min ₹609) are placeholders. The owner must set the real ones.**

Read the four policy pages (`/terms`, `/refund-policy`, `/privacy`, `/contact`). They are **drafts**. The owner must check that they match how he really runs the shop. Razorpay also requires these pages for approval.

---

## 4. Going live

### a) Razorpay (online payments)

1. Create an account at razorpay.com and complete KYC. Until it is approved, use **Test Mode** keys (`rzp_test_…`).
2. Dashboard → Settings → API Keys → **Generate** (choose *without IP whitelist*, because Vercel's IP changes).
3. Dashboard → Settings → Webhooks → add `https://YOUR-SITE/api/razorpay-webhook`, event **payment.captured**, and a secret of your choice.
4. Put the values into the environment (below).

Fee: 2% + 18% GST = **2.36% of each online payment**, deducted by Razorpay before it pays out. Nothing else is charged.

### b) Environment variables

Locally: copy `.env.example` to `.env.local` (`copy .env.example .env.local`, then `notepad .env.local`). On Vercel: Project → Settings → Environment Variables.

| Name | Meaning |
| --- | --- |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | from Razorpay. Leave empty = demo mode |
| `RAZORPAY_WEBHOOK_SECRET` | the secret you typed in the webhook |
| `ADMIN_PASSWORD` | the staff password (required when live) |
| `ADMIN_SESSION_SECRET` | any long random text |
| `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` | hosted database (needed on Vercel) |

**Never share `.env.local`, the Key Secret or the Turso token with anyone.**

### c) Hosting on Vercel + Turso (both have free plans)

1. turso.tech → create a database → copy the URL (`libsql://…`) and create a token.
2. Push the project to GitHub, import it in Vercel, add the environment variables above, deploy.
3. Add a custom domain (about ₹800 to ₹1,000 a year) if wanted.

Vercel's free *Hobby* plan is officially for non-commercial use. A shop making money should use a paid plan or another host (any normal Node server, or a VPS, works with `npm run build && npm start`, and there the local database file is fine).

---

## 5. How bookings behave

- Prices come from the server only. A customer cannot change the amount.
- A slot is **held for 10 minutes** while the customer pays, then released.
- The system assigns the smallest free console that has enough controllers, so a 2-player group takes the 2-controller PS2 first and leaves the 5-controller one for big groups.
- Double booking is impossible: the database itself refuses overlapping bookings on one console, even if two people press Pay at the same instant.
- Cancel at least 2 hours before start = full refund (staff press Refund). Late cancellation and no-shows are not refunded.
- A group more than 15 minutes late is flagged; staff may give the slot away.
- **Extend** adds 30 minutes at the 30-minute price for that group size, collected at the counter.
- **Walk-in** (staff): start a session for someone at the counter and record the cash.
- Reports page: monthly totals, per console type, per day, estimated Razorpay fees and a CSV download.

---

## 6. Tests

```
npm test                      # prices, rules and database checks (23 checks)
npm run build && npm start    # then, in another window:
node scripts/e2e.mjs http://localhost:3000    # 33 checks against the running demo site
```

The end-to-end test books slots, races several buyers for the same console, tests walk-ins, extensions, cancellations, refunds and reports. Run it on a fresh database (delete `data/`) and in demo mode.

Not covered by these tests: real money through Razorpay (test it once yourself with `rzp_test_` keys and a test card/UPI before launch) and the hosted Turso database.

---

## 7. Folder guide

- `app/` pages and API routes (`app/api/...`)
- `components/` booking form, payment button, staff dashboard
- `lib/config.js` shop details, consoles, hours · `lib/pricing.js` prices · `lib/db.js` database and double-booking triggers
- `scripts/` the tests
