import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { CarFront, Star } from "lucide-react";
import { db } from "@/db";
import { bookings, driverProfiles, flights, pools, users, zones } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { DRIVER_SHARE_BPS } from "@/lib/pricing";
import { inr } from "@/lib/format";
import { PageShell, Stat } from "@/components/ui";
import { DriverPanel, type DriverPoolView, type MemberView } from "@/components/driver-panel";

export const metadata: Metadata = { title: "Driver console" };
export const dynamic = "force-dynamic";

export type { DriverPoolView, MemberView };

export default async function DriverPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "driver") redirect(user.role === "admin" ? "/admin" : "/trips");

  const [profile] = await db.select().from(driverProfiles).where(eq(driverProfiles.userId, user.id)).limit(1);

  if (!profile) {
    return (
      <PageShell>
        <div className="card mx-auto max-w-lg p-10 text-center">
          <CarFront className="mx-auto size-8 text-flare" />
          <h1 className="mt-4 font-display text-xl font-semibold">Driver profile missing</h1>
          <p className="mt-2 text-sm text-mist">Your account has no vehicle attached. Contact ops to complete onboarding.</p>
        </div>
      </PageShell>
    );
  }

  // Gross merchandise value across my completed pools; payout at 80% share.
  const [earned] = await db
    .select({ gmv: sql<number>`coalesce(sum(${bookings.finalAmountInr}), 0)::int` })
    .from(bookings)
    .innerJoin(pools, and(eq(bookings.poolId, pools.id), eq(pools.driverId, user.id)))
    .where(and(eq(pools.status, "completed"), ne(bookings.status, "cancelled")));
  const gmv = earned?.gmv ?? 0;
  const payout = Math.round((gmv * DRIVER_SHARE_BPS) / 10_000);

  const [completedCount] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(pools)
    .where(and(eq(pools.driverId, user.id), eq(pools.status, "completed")));

  // My assigned / in-progress pool, with co-rider details.
  const currentRows = await db
    .select({ pool: pools, flight: flights, zone: zones })
    .from(pools)
    .innerJoin(flights, eq(pools.flightId, flights.id))
    .innerJoin(zones, eq(pools.zoneId, zones.id))
    .where(and(eq(pools.driverId, user.id), inArray(pools.status, ["assigned", "active"])))
    .limit(1);

  let current: DriverPoolView | null = null;
  if (currentRows[0]) {
    const memberRows = await db
      .select({ id: bookings.id, name: users.name, seats: bookings.seats, luggage: bookings.luggage })
      .from(bookings)
      .innerJoin(users, eq(bookings.passengerId, users.id))
      .where(and(eq(bookings.poolId, currentRows[0].pool.id), ne(bookings.status, "cancelled")));
    current = { ...currentRows[0], members: memberRows };
  }

  // Open pools anywhere on the board.
  const availableRows = await db
    .select({
      pool: pools,
      flight: flights,
      zone: zones,
      usedSeats: sql<number>`coalesce(sum(case when ${bookings.status} <> 'cancelled' then ${bookings.seats} else 0 end), 0)::int`,
    })
    .from(pools)
    .innerJoin(flights, eq(pools.flightId, flights.id))
    .innerJoin(zones, eq(pools.zoneId, zones.id))
    .leftJoin(bookings, eq(bookings.poolId, pools.id))
    .where(eq(pools.status, "forming"))
    .groupBy(pools.id, flights.id, zones.id)
    .orderBy(asc(pools.pickupWindowStart))
    .limit(8);

  const available: DriverPoolView[] = availableRows.map((r) => ({ pool: r.pool, flight: r.flight, zone: r.zone, usedSeats: r.usedSeats, members: [] }));

  const recentRows = await db
    .select({ pool: pools, flight: flights, zone: zones })
    .from(pools)
    .innerJoin(flights, eq(pools.flightId, flights.id))
    .innerJoin(zones, eq(pools.zoneId, zones.id))
    .where(and(eq(pools.driverId, user.id), eq(pools.status, "completed")))
    .orderBy(desc(pools.completedAt))
    .limit(5);

  return (
    <PageShell>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-flare">Driver console</p>
          <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight">{user.name}</h1>
          <p className="mt-1.5 flex items-center gap-2 text-sm text-mist">
            <CarFront className="size-4" /> {profile.vehicleModel} · <span className="font-mono">{profile.vehiclePlate}</span>
            <span className="mx-1">·</span>
            <Star className="size-3.5 fill-flare text-flare" /> {profile.rating}
          </p>
        </div>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        <Stat label="Lifetime payout" value={inr(payout)} sub={`${DRIVER_SHARE_BPS / 100}% share of ${inr(gmv)} rider fares`} />
        <Stat label="Pools completed" value={String(completedCount?.n ?? 0)} sub="Finished rides this account" />
        <Stat label="Vehicle capacity" value={`${profile.seatCapacity} seats`} sub={profile.verified ? "Verified license & plate" : "Verification pending"} />
      </div>

      <DriverPanel
        profileId={profile.id}
        initiallyOnline={profile.isOnline}
        seatCapacity={profile.seatCapacity}
        current={current}
        available={available}
        recent={recentRows.map((r) => ({ pool: r.pool, flight: r.flight, zone: r.zone, members: [], usedSeats: 0 }))}
      />
    </PageShell>
  );
}
