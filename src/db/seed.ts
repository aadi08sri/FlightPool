import "dotenv/config";
import { eq } from "drizzle-orm";
import { hashPassword } from "../lib/auth";
import { db } from "./index";
import {
  bookings,
  driverProfiles,
  flights,
  payments,
  pools,
  reports,
  users,
  zones,
} from "./schema";
import { generateOtp, paymentOrderRef, poolCode } from "../lib/ids";
import { applyDiscount, discountBpsForMembers, pickupWindowFor, quoteForZone } from "../lib/pricing";

/**
 * Idempotent demo seed — safe to run repeatedly; it exits when the admin
 * account already exists.
 *
 *   npx tsx src/db/seed.ts
 *
 * Demo accounts (password: FlightPool@123 for every account):
 *   admin@flightpool.app   · admin
 *   ravi@flightpool.app    · driver  (Toyota Innova Crysta · KA 05 MJ 4321)
 *   aisha@flightpool.app   · passenger (has trip history + an assigned ride)
 *   kabir@flightpool.app   · passenger
 *   meera@flightpool.app   · passenger
 */

const H = 60 * 60_000;
const now = Date.now();

async function main() {
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, "admin@flightpool.app"))
    .limit(1);

  if (existing) {
    console.log("✔ Seed already applied (admin@flightpool.app exists) — nothing to do.");
    return;
  }

  console.log("Seeding FlightPool demo data…");
  const password = await hashPassword("FlightPool@123");

  // ── Users ────────────────────────────────────────────────────────────────
  const [admin] = await db
    .insert(users)
    .values({ name: "FlightPool Ops", email: "admin@flightpool.app", passwordHash: password, role: "admin" })
    .returning();

  const [ravi] = await db
    .insert(users)
    .values({ name: "Ravi Sharma", email: "ravi@flightpool.app", passwordHash: password, role: "driver", phone: "+91 98450 12345" })
    .returning();

  const [aisha] = await db
    .insert(users)
    .values({ name: "Aisha Verma", email: "aisha@flightpool.app", passwordHash: password, role: "passenger", phone: "+91 90040 22871" })
    .returning();

  const [kabir] = await db
    .insert(users)
    .values({ name: "Kabir Anand", email: "kabir@flightpool.app", passwordHash: password, role: "passenger", phone: "+91 98220 91436" })
    .returning();

  const [meera] = await db
    .insert(users)
    .values({ name: "Meera Iyer", email: "meera@flightpool.app", passwordHash: password, role: "passenger", phone: "+91 97411 60258" })
    .returning();

  await db.insert(driverProfiles).values({
    userId: ravi.id,
    vehicleModel: "Toyota Innova Crysta",
    vehiclePlate: "KA 05 MJ 4321",
    licenseNumber: "KA05-2021-0012345",
    seatCapacity: 6,
    isOnline: true,
    rating: "4.87",
    verified: true,
  });

  // ── Zones ────────────────────────────────────────────────────────────────
  const zoneRows = await db
    .insert(zones)
    .values([
      { name: "Koramangala", code: "KORA", distanceKm: "9.0", baseFareInr: 299, perKmInr: 18 },
      { name: "Indiranagar", code: "INDI", distanceKm: "11.0", baseFareInr: 299, perKmInr: 18 },
      { name: "HSR Layout", code: "HSR", distanceKm: "12.0", baseFareInr: 329, perKmInr: 18 },
      { name: "MG Road & CBD", code: "MGCBD", distanceKm: "13.5", baseFareInr: 349, perKmInr: 16 },
      { name: "JP Nagar", code: "JP", distanceKm: "14.0", baseFareInr: 329, perKmInr: 18 },
      { name: "Hebbal", code: "HEB", distanceKm: "28.0", baseFareInr: 349, perKmInr: 15 },
      { name: "Whitefield", code: "WFLD", distanceKm: "37.0", baseFareInr: 399, perKmInr: 14 },
      { name: "Electronic City", code: "ELCT", distanceKm: "52.0", baseFareInr: 449, perKmInr: 13 },
    ])
    .returning();
  const zoneByCode = Object.fromEntries(zoneRows.map((z) => [z.code, z]));

  // ── Flights (times relative to seed time so the demo always looks live) ──
  const flightRows = await db
    .insert(flights)
    .values([
      { flightNumber: "AI-502", airline: "Air India", direction: "arrival", remoteCity: "New Delhi", remoteCode: "DEL", departsAt: new Date(now - 1.0 * H), arrivesAt: new Date(now + 1.2 * H), status: "on_time", terminal: "T2", gate: "B12" },
      { flightNumber: "6E-2214", airline: "IndiGo", direction: "arrival", remoteCity: "Goa", remoteCode: "GOI", departsAt: new Date(now + 1.9 * H), arrivesAt: new Date(now + 3 * H), status: "on_time", terminal: "T1", gate: "A6" },
      { flightNumber: "AI-2334", airline: "Air India", direction: "arrival", remoteCity: "Kochi", remoteCode: "COK", departsAt: new Date(now + 4.4 * H), arrivesAt: new Date(now + 5.6 * H), status: "delayed", terminal: "T2", gate: "B3" },
      { flightNumber: "UK-872", airline: "Vistara", direction: "arrival", remoteCity: "Mumbai", remoteCode: "BOM", departsAt: new Date(now + 8.1 * H), arrivesAt: new Date(now + 9.75 * H), status: "scheduled", terminal: "T2" },
      { flightNumber: "QP-1710", airline: "Akasa Air", direction: "arrival", remoteCity: "Pune", remoteCode: "PNQ", departsAt: new Date(now + 19 * H), arrivesAt: new Date(now + 20.3 * H), status: "scheduled", terminal: "T1" },
      { flightNumber: "6E-5315", airline: "IndiGo", direction: "departure", remoteCity: "Kolkata", remoteCode: "CCU", departsAt: new Date(now + 2.5 * H), arrivesAt: new Date(now + 4.9 * H), status: "boarding", terminal: "T1", gate: "A22" },
      { flightNumber: "AI-640", airline: "Air India", direction: "departure", remoteCity: "New Delhi", remoteCode: "DEL", departsAt: new Date(now + 5 * H), arrivesAt: new Date(now + 7.8 * H), status: "on_time", terminal: "T2", gate: "C4" },
      { flightNumber: "UK-502", airline: "Vistara", direction: "departure", remoteCity: "Hyderabad", remoteCode: "HYD", departsAt: new Date(now + 9 * H), arrivesAt: new Date(now + 10.25 * H), status: "scheduled", terminal: "T2" },
      { flightNumber: "6E-6123", airline: "IndiGo", direction: "departure", remoteCity: "Jaipur", remoteCode: "JAI", departsAt: new Date(now + 26 * H), arrivesAt: new Date(now + 28.5 * H), status: "scheduled", terminal: "T1" },
      { flightNumber: "6E-1008", airline: "IndiGo", direction: "arrival", remoteCity: "Chennai", remoteCode: "MAA", departsAt: new Date(now - 15 * H), arrivesAt: new Date(now - 14 * H), status: "on_time", terminal: "T1" },
    ])
    .returning();
  const flightByNumber = Object.fromEntries(flightRows.map((f) => [f.flightNumber, f]));

  // ── Pool A — yesterday's completed ride (Aisha + Kabir → Koramangala) ────
  {
    const flight = flightByNumber["6E-1008"];
    const zone = zoneByCode["KORA"];
    const window = pickupWindowFor({ direction: "from_airport", flightDepartsAt: flight.departsAt, flightArrivesAt: flight.arrivesAt, distanceKm: Number(zone.distanceKm) });
    const [pool] = await db.insert(pools).values({
      code: poolCode(flight.flightNumber, zone.code),
      direction: "from_airport",
      flightId: flight.id,
      zoneId: zone.id,
      status: "completed",
      pickupWindowStart: window.start,
      pickupWindowEnd: window.end,
      driverId: ravi.id,
      assignedAt: new Date(now - 15 * H),
      startedAt: new Date(now - 13.8 * H),
      completedAt: new Date(now - 13 * H),
    }).returning();

    const bps = discountBpsForMembers(2);
    for (const pax of [aisha, kabir]) {
      const quote = quoteForZone(zone, 1);
      const { discountInr, finalInr } = applyDiscount(quote.baseAmountInr, bps);
      const [booking] = await db.insert(bookings).values({
        reference: `FP-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
        passengerId: pax.id,
        flightId: flight.id,
        zoneId: zone.id,
        poolId: pool.id,
        direction: "from_airport",
        seats: 1,
        luggage: 1,
        status: "completed",
        baseAmountInr: quote.baseAmountInr,
        discountBps: bps,
        discountInr,
        finalAmountInr: finalInr,
        createdAt: new Date(now - 19 * H),
      }).returning();
      await db.insert(payments).values({
        bookingId: booking.id,
        orderRef: paymentOrderRef(),
        amountInr: finalInr,
        status: "captured",
        method: "card_test",
        capturedAt: new Date(now - 18.8 * H),
      });
    }
  }

  // ── Pool B — tonight's assigned arrival (Aisha + Kabir, Ravi driving) ────
  {
    const flight = flightByNumber["6E-2214"];
    const zone = zoneByCode["INDI"];
    const window = pickupWindowFor({ direction: "from_airport", flightDepartsAt: flight.departsAt, flightArrivesAt: flight.arrivesAt, distanceKm: Number(zone.distanceKm) });
    const [pool] = await db.insert(pools).values({
      code: poolCode(flight.flightNumber, zone.code),
      direction: "from_airport",
      flightId: flight.id,
      zoneId: zone.id,
      status: "assigned",
      pickupWindowStart: window.start,
      pickupWindowEnd: window.end,
      driverId: ravi.id,
      otp: generateOtp(),
      otpIssuedAt: new Date(now - 0.4 * H),
      assignedAt: new Date(now - 0.4 * H),
    }).returning();

    const bps = discountBpsForMembers(2);
    for (const pax of [aisha, kabir]) {
      const quote = quoteForZone(zone, 1);
      const { discountInr, finalInr } = applyDiscount(quote.baseAmountInr, bps);
      const [booking] = await db.insert(bookings).values({
        reference: `FP-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
        passengerId: pax.id,
        flightId: flight.id,
        zoneId: zone.id,
        poolId: pool.id,
        direction: "from_airport",
        seats: 1,
        luggage: 1,
        status: "assigned",
        baseAmountInr: quote.baseAmountInr,
        discountBps: bps,
        discountInr,
        finalAmountInr: finalInr,
        createdAt: new Date(now - 5 * H),
      }).returning();
      await db.insert(payments).values({
        bookingId: booking.id,
        orderRef: paymentOrderRef(),
        amountInr: finalInr,
        status: "captured",
        method: "card_test",
        capturedAt: new Date(now - 5 * H),
      });
    }
  }

  // ── Pool C — forming departure pool (Meera solo → HSR, joinable) ─────────
  {
    const flight = flightByNumber["UK-502"];
    const zone = zoneByCode["HSR"];
    const window = pickupWindowFor({ direction: "to_airport", flightDepartsAt: flight.departsAt, flightArrivesAt: flight.arrivesAt, distanceKm: Number(zone.distanceKm) });
    const [pool] = await db.insert(pools).values({
      code: poolCode(flight.flightNumber, zone.code),
      direction: "to_airport",
      flightId: flight.id,
      zoneId: zone.id,
      status: "forming",
      pickupWindowStart: window.start,
      pickupWindowEnd: window.end,
    }).returning();

    const quote = quoteForZone(zone, 1);
    await db.insert(bookings).values({
      reference: `FP-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      passengerId: meera.id,
      flightId: flight.id,
      zoneId: zone.id,
      poolId: pool.id,
      direction: "to_airport",
      seats: 1,
      luggage: 2,
      status: "pooling",
      baseAmountInr: quote.baseAmountInr,
      discountBps: 0,
      discountInr: 0,
      finalAmountInr: quote.baseAmountInr,
      createdAt: new Date(now - 2 * H),
    });
  }

  // ── Ops reports for the admin console ────────────────────────────────────
  await db.insert(reports).values([
    {
      reporterId: kabir.id,
      type: "delay",
      message: "Flight 6E-1008 baggage belt took 40 minutes — pool pickup window should flex for late bags.",
      status: "open",
      createdAt: new Date(now - 20 * H),
    },
    {
      reporterId: aisha.id,
      type: "fare_dispute",
      message: "Toll charge on my last pooled ride looked duplicated on the invoice breakdown.",
      status: "resolved",
      resolutionNote: "Reviewed with driver — toll was charged once; updated invoice copy shared with rider.",
      createdAt: new Date(now - 62 * H),
      resolvedAt: new Date(now - 58 * H),
    },
  ]);

  console.log(`✔ Seed complete: ${5 + 0} users, ${zoneRows.length} zones, ${flightRows.length} flights, 3 pools.`);
  console.log("  Sign in as aisha@flightpool.app / FlightPool@123 to explore the demo.");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(() => process.exit());
