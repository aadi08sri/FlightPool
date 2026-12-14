# FlightPool
**Airport rides, pooled intelligently.**

FlightPool is a full-stack ride-sharing platform that matches passengers on the same flight heading to the same city zone into a single verified vehicle. It uses deterministic matching to eliminate search latency and a pure-function pricing engine to ensure fair, transparent fares.

![FlightPool UI Preview](https://github.com/aadi08sri/FlightPool/assets/...) <!-- Replace with an actual screenshot -->

## 🚀 Key Features

*   **Deterministic Matching**: Pools are keyed by `(flight, zone)`. No fuzzy search needed — riders on the same flight heading to the same zone are automatically matched into the earliest open pool.
*   **Dynamic Pricing**: Pricing engine recalculates fares in real-time as pool members join/cancel, offering up to 40% savings.
*   **Secure & Hardened Auth**: Implements `bcrypt` password hashing, short-lived JWTs in `HttpOnly` cookies, and double-submit CSRF protection.
*   **OTP-Verified Pickups**: Secure handshake between passengers and drivers ensures ride integrity.
*   **Admin Dashboard**: Full operational oversight including fare disputes, SOS reports, and user management.

## 🛠 Tech Stack

- **Framework**: Next.js 16 (App Router)
- **Language**: TypeScript
- **Database**: PostgreSQL with Drizzle ORM
- **Styling**: Tailwind CSS & Framer Motion
- **Testing**: Node Native Test Runner (`tsx`)

## 🏗 Architecture Highlights

### The Pooling Algorithm
Instead of real-time GPS tracking for matching, FlightPool uses a **flight-anchored** approach. Because the flight schedule and zone geography are known, the pickup window is derived deterministically:
- `from_airport`: `wheels_down + 20 min`
- `to_airport`: `departure_time - (75 min + distance_adjustment)`

This ensures the system is **fair, explainable, and safe under concurrency**.

### Pricing Engine
The pricing logic resides in a **pure-function core** (`src/lib/pricing.ts`). It handles the discount curve (0% → 25% → 33% → 40%) without side effects, making it perfectly verifiable via unit tests.

## 🏁 Getting Started

### Prerequisites
- Node.js 22+
- Docker (for PostgreSQL)

### Setup
1. **Clone the repo**:
   ```bash
   git clone https://github.com/aadi08sri/FlightPool.git
   cd FlightPool
   ```
2. **Setup DB**:
   ```bash
   docker run --name flightpool-db -e POSTGRES_PASSWORD=postgres -p 5432:5432 -d postgres:16
   ```
3. **Install & Seed**:
   ```bash
   npm install
   npx drizzle-kit push --force
   npx tsx src/db/seed.ts
   ```
4. **Run**:
   ```bash
   npm run dev
   ```

## 🔐 Demo Accounts
After seeding, use these credentials to explore the platform:
| Role | Email | Password |
| :--- | :--- | :--- |
| **Passenger** | `aisha@flightpool.app` | `FlightPool@123` |
| **Driver** | `ravi@flightpool.app` | `FlightPool@123` |
| **Admin** | `admin@flightpool.app` | `FlightPool@123` |

---
*Built with professional-grade engineering patterns for college placement readiness.*
