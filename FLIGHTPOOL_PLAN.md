# FlightPool — Architecture & Phase Plan

> Living document. Tracks the original ten-phase plan against what is actually
> implemented in this repository. Statuses reflect the code, not aspirations.

## Phase log

| Phase | Scope | Status | Where it lives |
| --- | --- | --- | --- |
| 0 | Repo, environment, DB connection, CI-ready scripts | ✅ Done | `package.json`, `drizzle.config.json`, `src/db/index.ts` |
| 1 | Passenger/driver/admin auth, JWT, server-side role authorization | ✅ Done | `src/lib/auth.ts`, `src/lib/security.ts`, `src/app/api/auth/*` |
| 2 | Mock flight verification + destination zones | ✅ Done | `src/app/api/flights`, `src/app/api/zones`, `flights`/`zones` tables |
| 3 | Booking + database-backed pricing engine | ✅ Done | `src/lib/pricing.ts`, `src/app/api/bookings` |
| 4 | Deterministic zone/time matching + pools | ✅ Done | `src/lib/matching.ts` |
| 5 | Driver availability, assignment, OTP, ride lifecycle | ✅ Done | `src/lib/driver.ts`, `src/app/driver` |
| 6 | Real-time tracking & maps | ⏳ Next | polling/refresh today; Socket.IO planned |
| 7 | Razorpay Test Mode payments | ✅ Done | `src/app/api/bookings/[id]/payment`, `PayButton` modal |
| 8 | Admin tools, disputes, SOS reports | ✅ Done | `src/app/admin`, `reports` table |
| 9 | Hardening, full test suite, documentation, deployment | ✅ Done | unit tests + CI (`tests/`, `.github/workflows/ci.yml`), iframe-proof auth |

## Architectural decisions (and why)

### 1. Pools are keyed deterministically on `(flight, zone)`

Every pooled rider shares exactly one flight and exactly one destination zone, so
matching is a lookup, not a search. The matcher finds the earliest open pool with
remaining seat capacity and joins it; otherwise it forms a pool whose pickup
window is derived from the flight schedule and zone distance:

- `from_airport`: window centered on `arrival + 20 min` (deplane, bags)
- `to_airport`: window centered on `departure − (75 min + distance × 1.6 min)`

This keeps matching **fair, explainable, and safe under concurrency** (transactional
placement, deterministic pool codes with collision retry, seat-sum capacity).

### 2. Pricing is a pure-function core

`src/lib/pricing.ts` has no I/O — quote, discount curve (0/25/33/40%), shared
windows and take-rates are pure and independently testable. Every membership
change (join/cancel) re-prices the whole pool in one transaction, so riders
watch their fare drop when someone joins.

### 3. OTP-verified pickup

The pool OTP is issued when a driver accepts. Riders see it instantly; the driver
must present it to transition `assigned → active`. One assigned/active pool per
driver is enforced server-side, and pricing freezes once a pool stops forming.

### 4. Auth hardened like a production service

bcrypt(12) password hashing, 2-hour HS256 JWT in an `HttpOnly` cookie, double-submit
CSRF on every mutation, exact `Origin==Host` checks, fixed-window IP rate limiting
on login/register, and a single generic invalid-credentials error. Role and status
are re-read from Postgres on every request — suspended accounts fail closed.

### 5. Money is integer rupees; payments are idempotent

`payments.booking_id` is unique, `order_test_*` refs are unique, and re-capturing
a paid booking returns the existing record. Money never lives in floats.

## Deferred / next

- **Socket.IO tracking + map tiles** (phase 6): server-rendered state with client
  refresh covers correctness today; live GPS streaming is the clear next slice.
- **Real Razorpay checkout**: the endpoint shape already mirrors orders/capture.
- **Auth integration tests**: vitest covers the pricing/id cores today; HTTP-level
  auth flow tests against a disposable test-DB are the next test slice.
- **Notifications**: the OTP + assignment moments are the two highest-value hooks.
