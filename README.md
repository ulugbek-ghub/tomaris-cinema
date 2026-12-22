# Toʻmaris Cinema — onlayn chipta

Public ticket-booking site for Toʻmaris Cinema: the printed
schedule seeded for the rolling week, live seat holds, demo/Stripe checkout, and a
staff admin panel at `/admin`.

- **Frontend:** React 19 + Vite + Tailwind v4 (mobile-first public site, desktop-first admin)
- **Backend:** Node.js + Express 5 + built-in `node:sqlite` (`server/`)
- **Payments:** demo sandbox by default, Stripe Checkout (test mode) when configured

## Run it

```bash
npm install
npm run dev
```

`npm run dev` starts the API on `http://localhost:8787` and Vite on
`http://localhost:5173` (Vite proxies `/api` to the API). Open
<http://localhost:5173> for the customer site and
<http://localhost:5173/admin> for the admin panel.

Other scripts:

| Script | What it does |
| --- | --- |
| `npm run dev` | API + Vite dev server together |
| `npm run dev:web` | Vite only (expects the API on `PORT`, default 8787) |
| `npm run dev:server` | API only, restarting on file changes |
| `npm run stripe:listen` | Forwards Stripe test webhooks to the local API (needs Stripe CLI, see Payments) |
| `npm run build` | Typecheck and build the frontend into `dist/` |
| `npm start` | Serve the built site **and** the API from one process on `PORT` (default 8787) |
| `npm run typecheck` | `tsc -b --noEmit` |
| `npm run lint` | ESLint |
| `npm test` | Frontend unit tests (Vitest) |
| `npm run test:server` | Backend integration tests (`node --test`, in-memory SQLite) |

For production: `npm run build && NODE_ENV=production npm start` with the env
vars from `.env.example` set (`ADMIN_PASSWORD` is required in production, as is
serving over HTTPS with `COOKIE_SECURE=1`).

## Configuration

Copy `.env.example` to `.env`. It is git-ignored and loaded at start-up.

| Variable | Default | Notes |
| --- | --- | --- |
| `PORT` | `8787` | API (and production web) port |
| `DATABASE_PATH` | `server/data/cinema.db` | SQLite file, created and seeded on first start |
| `ADMIN_PASSWORD` | `tomaris-admin` in dev, required in production | Shared staff password |
| `ADMIN_SESSION_SECRET` | derived from password / dev fallback | HMAC key for the admin cookie |
| `COOKIE_SECURE` | unset | Set to `1` behind HTTPS |
| `PAYMENT_PROVIDER` | `demo` | `demo` or `stripe` |
| `STRIPE_SECRET_KEY` | unset | `sk_test_…` to enable Stripe test mode |
| `STRIPE_WEBHOOK_SECRET` | unset | `whsec_…` for `/api/stripe/webhook` |
| `APP_URL` | `http://localhost:8787` | Base URL for Stripe return links |

## Payments

**Demo (default).** No money moves. After the booking form the customer sees a
clearly labelled sandbox payment screen (`Demo toʻlov`) where a simulated card is
approved or declined. It exercises the exact same booking/hold path as Stripe:
create pending booking (15-minute seat hold) → pay → ticket.

**Stripe test mode.** Set `PAYMENT_PROVIDER=stripe` and `STRIPE_SECRET_KEY=sk_test_…`.
Bookings redirect to Stripe-hosted Checkout. UZS is a two-decimal currency
for Stripe's API — `unit_amount` is in tiyin (1/100 soʻm), so a 40 000 soʻm
ticket is sent as `4 000 000`. The booking is confirmed on return via
`GET /api/bookings/:reference/confirm` (checks `payment_status` of the Checkout
Session) and/or by webhook. For webhooks locally, install and log in to the
Stripe CLI once (`stripe login`), then run in a second terminal:

```bash
npm run stripe:listen
```

Put the printed `whsec_…` into `STRIPE_WEBHOOK_SECRET` in `.env`. (Recent
versions of the CLI require naming the events — the npm script already does:
`checkout.session.completed`, `checkout.session.async_payment_succeeded`,
`checkout.session.expired`.) If `PAYMENT_PROVIDER=stripe`
but the key does not start with `sk_`, the server stays in `demo` and the admin
header shows the active provider.

## How the business rules are enforced

- **Schedule.** First start seeds today + 6 days from the printed template (one
  hall, 2D). Each new day is seeded on first view after midnight; days a staff
  member has touched are never overwritten. Sessions that already started are
  not bookable.
- **Pricing.** Under 3 free; 3–7 pay 40 000 soʻm at daytime sessions and full
  price from 18:00; adults pay the session price. Max 10 seats per booking. The
  server recomputes every total from the session and categories; browser prices
  are never trusted.
- **Seats.** Occupancy lives in SQLite (`bookings` / `booking_seats`). A booking
  holds its seats for 15 minutes while pending; creation checks conflicts inside
  a `begin immediate` transaction, so two customers cannot buy the same seat.
  Expired holds free their seats automatically.
- **Admin (`/admin`).** Shared password → HMAC-signed HttpOnly cookie (12 h),
  rate-limited login. Tabs: overview (today/week revenue, tickets, active holds,
  7-day bars), schedule (week strip, add/edit/delete sessions with hall/time
  clash detection), films (add/edit/archive), bookings (filter, cancel pending
  holds). Reset-week restores the printed template, clears holds, and keeps paid
  bookings.
- **Guards.** A film with upcoming sessions cannot be archived; a session with
  paid bookings cannot be deleted; paid bookings cannot be cancelled from the
  admin — refunds are handled manually in the payment provider's dashboard.

## Project layout

```
server/
  index.mjs      Express app: public API, admin API, Stripe webhook, static dist/
  db.mjs         SQLite schema, seeding, holds, bookings, admin mutations
  seed.mjs       Printed schedule, films, cinema contacts
  pricing.mjs    Server-side price and input validation
  auth.mjs       Admin cookie auth + rate limiter
  payments.mjs   Demo and Stripe providers
  api.test.mjs   Integration tests on in-memory SQLite
src/
  App.tsx        Public site shell + payment return handling
  admin/         Admin panel (login, shell, overview, schedule, films, bookings)
  components/    schedule, seats, checkout, layout, ui
  domain/        Shared types + client mirrors of pricing / seat map
  lib/           API client, router, dates, validation
  stores/        Zustand stores (programme, booking selection)
scripts/dev.mjs  Runs API + Vite together
public/posters/  Official film posters served at /posters/*.jpg
```

## Deploying (Vercel demo)

The public demo runs on Vercel at **https://tomaris-cinema.vercel.app** and is
connected to the GitHub repo, so a push to `main` redeploys it.

- `vercel.json` — build (`npm run build`), serves `dist/`, rewrites `/api/*` to
  the single serverless function and falls back to `index.html` for the SPA.
- `api/index.mjs` — Vercel entry point; hands every API request to the same
  Express app (`createApp()` in `server/index.mjs`) the local server uses.
- On Vercel the SQLite file lives in `/tmp` (`defaultDbPath()` in
  `server/db.mjs`), the only writable directory. **Demo only:** bookings,
  sessions and admin edits reset whenever the serverless instance recycles.
  For persistent data, move the database to a hosted store (e.g. Turso or
  Postgres) — the local server (`npm start`) keeps using `server/data/cinema.db`.
- Production environment variables set in the Vercel project:
  `ADMIN_PASSWORD` (secret — demo value kept locally in the git-ignored
  `.vercel-demo-admin.txt`) and `COOKIE_SECURE=1` (admin cookie over HTTPS).
- Payments on the demo are the **sandbox** provider (`PAYMENT_PROVIDER` unset):
  no money moves, the checkout shows the clearly labelled test payment screen.
- Node version: Vercel's default (26.x), which has the built-in `node:sqlite`.

## Film posters

Each film carries an optional `posterUrl` (stored in the `films.poster_url`
column). The four seeded films use official key art downloaded into
`public/posters/` (640×960 JPEGs, served at `/posters/<name>.jpg`):

| Film | File | Artwork |
| --- | --- | --- |
| Знакомство с Факерами: Новая глава | `fakerlar.jpg` | *Focker In-Law* (2026), Universal Pictures |
| Призрачный солдат | `soldat.jpg` | *Ghost Soldier* (2026), Columbia Pictures |
| Жестокая ночь 2 | `noch2.jpg` | *Violent Night 2* (2026), Universal Pictures |
| Женщина в черном. Восставшая | `tenung.jpg` | *Tenung* (2025), MD Pictures — the Russian release title |

The images were taken from public listings (TMDB / Letterboxd). They are the
distributors' artwork, fine for this demo; before a public launch, replace
them with the cinema's own press-kit files or confirm distribution rights.
To drop in a poster, put the file in `public/posters/` and set its path in
**Admin → Filmlar → Tahrirlash → "Poster rasmi"** (an absolute `https://` URL
also works). A film without `posterUrl`, or one whose image fails to load,
falls back to the generated two-colour, genre-themed placeholder — never a
broken image.

## API overview

Public: `GET /api/health`, `GET /api/programme`, `GET /api/sessions/:id/occupied`,
`POST /api/bookings`, `GET /api/bookings/:reference`,
`POST /api/bookings/:reference/demo-pay|confirm|cancel`, `POST /api/bookings/lookup`,
`POST /api/stripe/webhook`.

Admin (cookie required): `POST /api/admin/login|logout`, `GET /api/admin/me|overview|programme|bookings`,
`POST|PUT|DELETE /api/admin/sessions`, `POST|PUT|DELETE /api/admin/films`,
`POST /api/admin/bookings/:reference/cancel`, `POST /api/admin/reset`.
