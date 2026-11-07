# FlightPool

**Airport rides, pooled intelligently.** FlightPool matches riders on the same flight heading to the same city zone into one verified car — deterministic pool matching, OTP-verified pickup, flat zone fares that drop as the pool fills, test-mode payments, and a full operations admin console.

Built as a fullstack reference project: Next.js (App Router) + PostgreSQL + Drizzle ORM, with server-side role authorization, hardened auth, and a pure-function pricing/matching core.

---

## Table of contents

- [Feature tour](#feature-tour)
- [Demo accounts](#demo-accounts)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [The pooling algorithm](#the-pooling-algorithm)
- [Pricing engine](#pricing-engine)
- [Ride lifecycle](#ride-lifecycle)
- [Security model](#security-model)
- [Payments](#payments)
- [API reference](#api-reference)
- [Getting started](#getting-started)
- [Roadmap](#roadmap)

---

## Feature tour

| Area | What ships |
| --- | --- |
| Auth | Passenger/driver registration (role assigned server-side), shared login incl. seeded admin, bcrypt hashing, short-lived JWT in an HttpOnly cookie, CSRF double-submit on mutations, exact-origin checks, IP rate limits, generic credential errors |
| Flight verification | Mock flight board: forgiving flight-number lookup (`6e2214` → `6E-2214`) with arrival/departure awareness |
| Zones & fares | Flat-fare city zones with base + per-km rates, editable live from the admin console |
| Pooling | Deterministic matcher keyed on `(flight, zone)` with capacity checks, auto pool formation, and pickup windows derived from flight schedule + zone distance |
| Pricing | Pure-function engine; pool discount curve 0% → 25% → 33% → 40% that re-prices **every rider in the pool** when membership changes |
| Driver console | Availability toggle, forming-pool board, one-ride-at-a-time enforcement, OTP pickup handshake, completion + payout ledger |
| Passenger | Multi-step booking wizard, trip ledger, co-rider + assigned-driver visibility, pickup OTP, cancel with automatic pool re-pricing |
| Payments | Razorpay Test Mode-style captures with **idempotent** order refs (one payment per booking, re-clicks never double-charge) |
| Ops | SOS + dispute reports from any trip, admin triage workflow, user suspend/reinstate, pool monitor, GMV/revenue KPIs |

## Demo accounts

After seeding (see [Getting started](#getting-started)):

| Account | Role | Notes |
| --- | --- | --- |
| `aisha@flightpool.app` | passenger | Has trip history + a ride assigned for tonight |
| `kabir@flightpool.app` | passenger | Co-rider in Aisha's pools |
| `meera@flightpool.app` | passenger | Sitting in a forming pool you can join |
| `ravi@flightpool.app` | driver | Toyota Innova Crysta · `KA 05 MJ 4321` |
| `admin@flightpool.app` | admin | Operations console |

Password for all demo accounts: **`FlightPool@123`**

A good end-to-end demo: sign in as Aisha → view tonight's trip OTP → sign in as Ravi → accept/verify OTP → complete the ride → sign in as Meera → book the same flight + zone to watch fares re-price live.

## Tech stack

- **Next.js 16 (App Router)** — server components for data, route handlers for mutations
- **React 19** + framer-motion for interaction detail
- **PostgreSQL** via **Drizzle ORM** (transactional matching, unique constraints as correctness guards)
- **Tailwind CSS 4** design system
- **jose** (JWT), **bcryptjs**, **zod** (input validation)

## Project structure

```
src/
├── app/
│   ├── page.tsx                  # Marketing site (live fare board, savings, safety)
│   ├── login/  register/         # Split-panel auth screens
│   ├── book/                     # Booking wizard (flight → riders → zone → pool → pay)
│   ├── trips/  trips/[id]/       # Passenger console + boarding-pass trip detail
│   ├── driver/                   # Driver console
│   ├── admin/                    # Operations console
│   └── api/                      # All mutations; consistent {data}/{error} envelope
├── db/
│   ├── schema.ts                 # 8 tables: users, driver_profiles, flights, zones,
│   │                             # pools, bookings, payments, reports
│   └── seed.ts                   # Idempotent demo seed (npx tsx src/db/seed.ts)
├── lib/
│   ├── auth.ts                   # JWT sessions, bcrypt, safe user projection
│   ├── security.ts               # CSRF double-submit, origin check, rate limiter
│   ├── pricing.ts                # Pure pricing engine (quotes, discount curve, windows)
│   ├── matching.ts               # Deterministic pool placement + cancel/re-price
│   ├── driver.ts                 # Pool lifecycle: accept → start(OTP) → complete
│   └── ids.ts                    # Booking refs, OTPs, order refs, pool codes
├── tests/                        # Vitest unit tests for the pure cores
├── .github/workflows/ci.yml      # CI: schema push → tests → seed → typecheck → build
└── components/                   # Design system + feature panels
```

## The pooling algorithm

Pooling v1 is deliberately **deterministic** — no fuzzy scoring, no heuristics that drift:
a pool is uniquely keyed by `(flight_id, zone_id)`.

```
placeBookingInPool(flight, zone, seats):
  1. find earliest-created pool with status = forming, same flight + zone,
     and remaining capacity ≥ seats            # reuse
  2. else create a new pool whose pickup window is derived from the flight:
       from_airport → arrival_time + 20 min (deplane + bags)
       to_airport   → departure − (75 min buffer + zone drive time)
  3. insert the booking, then re-price EVERY member against the
     pool-size discount curve                  # everyone saves together
```

Properties that fall out of this design:

- **Fair** — every rider on the same flight + zone gets the same per-seat price.
- **Explainable** — support can always answer "why was I pooled here?" with one DB row.
- **Safe under concurrency** — placement runs in a transaction; pool codes are
  deterministic with a collision-retry suffix; capacity is enforced by seat sums.
- **Self-healing** — cancellations re-run the same re-price pass (discounts drop
  back), and empty pools are tombstoned.

## Pricing engine

Pure functions in `src/lib/pricing.ts`:

```
fare/seat  = zone.baseFare + zone.perKm × zone.distanceKm
base       = seats × fare/seat
discount   = 0%  (1 rider) · 25% (2) · 33% (3) · 40% (4+)
driver cut = 80% of captured rider fares  ·  platform take = 20%
```

## Ride lifecycle

```
pool:     forming ──acceptPool──▶ assigned ──startPool(otp)──▶ active ──completePool──▶ completed
booking:  pooling ──────────────▶ assigned ──────────────────▶ in_ride ──────────────▶ completed
```

- A driver may hold **at most one** assigned/active pool.
- The OTP is generated at assignment; riders see it immediately, drivers must
  enter it to start the ride (wrong-car pickups become impossible).
- Bookings freeze pricing once a pool leaves `forming`.

## Security model

- Passwords hashed with **bcrypt** (cost 12); hashes are never selected outside the login path.
- **JWT (HS256, 2 h TTL)** in an `HttpOnly` cookie, registered server-side in a
  `sessions` table via its `jti` — **logout revokes the token in Postgres**, so a signed-out
  session is dead even if a browser fails to evict the cookie. Production cookies are
  `SameSite=None; Secure; Partitioned` (CHIPS) so sessions survive third-party preview
  iframes that block non-partitioned cookies; a sessionStorage-mirrored
  `Authorization: Bearer` fallback covers storage-partitioned contexts. CSRF is enforced
  independently of SameSite via a double-submit token + exact `Origin` vs `Host` checks.
- Login/register are **IP rate-limited**; failures use one generic
  `INVALID_CREDENTIALS` message (no account-existence oracle).
- Authorization always re-reads role/status **from Postgres per request** — suspended
  accounts die on their very next request, never on a stale token claim.
- Every API response uses one envelope: `{ "data": … }` or `{ "error": { code, message } }`.

## Payments

Razorpay Test Mode simulation: the checkout modal mirrors the real Razorpay flow, the
server issues `order_test_*` refs, and capture is **idempotent** (a uniqueness
constraint guarantees one payment row per booking — replays return the existing record).
Swapping in the real `razorpay` SDK behind the same endpoint shape is the migration
path to production.

## API reference

| Method + path | Auth | Purpose |
| --- | --- | --- |
| `POST /api/auth/register` | public (rate-limited) | Passenger/driver signup; server assigns role |
| `POST /api/auth/login` | public (rate-limited) | Shared login; sets session + CSRF cookies |
| `POST /api/auth/logout` | CSRF | Clears session |
| `GET /api/auth/me` | session | Session restore |
| `GET /api/flights?number=` | public | Flight verification / board listing |
| `GET /api/zones` | public | Active zones + rates |
| `GET/POST /api/bookings` | passenger | List mine / create + match |
| `GET /api/bookings/:id` | owner/driver/admin | Trip detail |
| `POST /api/bookings/:id/cancel` | owner | Cancel + re-price pool |
| `POST /api/bookings/:id/payment` | owner | Idempotent test-mode capture |
| `POST /api/reports` | session | SOS / dispute filing |
| `POST /api/driver/status` | driver | Availability toggle |
| `POST /api/driver/pools/:id` | driver | `accept` / `start(otp)` / `complete` |
| `POST /api/admin/users/:id` | admin | suspend / activate |
| `POST/PATCH /api/admin/zones…` | admin | Zone + fare management |
| `POST /api/admin/reports/:id` | admin | investigate / resolve |

All mutations require same-origin + CSRF header. Role checks are server-side.

## Getting started

```bash
# prerequisites: Node.js 22+, PostgreSQL (or a hosted URL)
cp .env.example .env        # set DATABASE_URL (and JWT_SECRET in production)

npm install
npx drizzle-kit push        # create tables
npx tsx src/db/seed.ts      # demo data (idempotent)
npm run dev                 # http://localhost:3000
```

Production: `npm run build && npm start`. Set a strong `JWT_SECRET`;
the session cookie is `Secure` automatically when `NODE_ENV=production`.

### Tests & CI

```bash
npx vitest run        # 14 unit tests — pricing engine + id generators
npm run typecheck
npm run build
```

Every push to `main` runs [.github/workflows/ci.yml](./.github/workflows/ci.yml):
Postgres service → schema push → unit tests → **seed idempotency check** (runs the
seed twice) → typecheck → production build → production-dependency audit.

### Verification snapshot (last release)

- `npx vitest run` — **14/14 passing**
- `tsc --noEmit` — clean
- `next build` — 27 routes generated
- End-to-end browser pass: register → verify flight → pool matched → test-mode
  capture → OTP displayed → driver accepted → OTP start → drop-off completed

## Roadmap

See [FLIGHTPOOL_PLAN.md](./FLIGHTPOOL_PLAN.md) for the full phase log. Next up:
live Socket.IO location streaming, real Razorpay checkout, and SMS/WhatsApp notifications.
#   F l i g h t P o o l  
 