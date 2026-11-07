import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { desc, eq, inArray, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { bookings, flights, payments, pools, reports, users, zones, type Zone } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { PageShell } from "@/components/ui";
import { AdminPanel, type AdminKpis, type AdminPoolRow, type AdminReportRow, type AdminUserRow } from "@/components/admin-panel";

export const metadata: Metadata = { title: "Admin console" };
export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect(user.role === "driver" ? "/driver" : "/trips");

  const [pax] = await db.select({ n: sql<number>`count(*)::int` }).from(users).where(eq(users.role, "passenger"));
  const [drv] = await db.select({ n: sql<number>`count(*)::int` }).from(users).where(eq(users.role, "driver"));
  const [activeBk] = await db.select({ n: sql<number>`count(*)::int` }).from(bookings).where(inArray(bookings.status, ["pooling", "assigned", "in_ride"]));
  const [gmvRow] = await db.select({ gmv: sql<number>`coalesce(sum(${payments.amountInr}), 0)::int` }).from(payments).where(eq(payments.status, "captured"));
  const [openRep] = await db.select({ n: sql<number>`count(*)::int` }).from(reports).where(ne(reports.status, "resolved"));

  const kpis: AdminKpis = {
    passengers: pax?.n ?? 0,
    drivers: drv?.n ?? 0,
    activeBookings: activeBk?.n ?? 0,
    gmvInr: gmvRow?.gmv ?? 0,
    revenueInr: Math.round(((gmvRow?.gmv ?? 0) * 2000) / 10_000),
    openReports: openRep?.n ?? 0,
  };

  const userRows: AdminUserRow[] = await db
    .select({ id: users.id, name: users.name, email: users.email, role: users.role, status: users.status, createdAt: users.createdAt })
    .from(users)
    .orderBy(desc(users.createdAt))
    .limit(30);

  const zoneRows: Zone[] = await db.select().from(zones).orderBy(zones.distanceKm);

  const reportRowsRaw = await db
    .select({ report: reports, reporterName: users.name, bookingRef: bookings.reference })
    .from(reports)
    .innerJoin(users, eq(reports.reporterId, users.id))
    .leftJoin(bookings, eq(reports.bookingId, bookings.id))
    .orderBy(desc(reports.createdAt))
    .limit(20);
  const reportRows: AdminReportRow[] = reportRowsRaw;

  const poolRowsRaw = await db
    .select({
      pool: pools,
      flight: flights,
      zone: zones,
      driverName: users.name,
      members: sql<number>`count(case when ${bookings.status} is null or ${bookings.status} = 'cancelled' then null else 1 end)::int`,
    })
    .from(pools)
    .innerJoin(flights, eq(pools.flightId, flights.id))
    .innerJoin(zones, eq(pools.zoneId, zones.id))
    .leftJoin(users, eq(pools.driverId, users.id))
    .leftJoin(bookings, eq(bookings.poolId, pools.id))
    .groupBy(pools.id, flights.id, zones.id, users.name)
    .orderBy(desc(pools.createdAt))
    .limit(12);
  const poolRows: AdminPoolRow[] = poolRowsRaw as AdminPoolRow[];

  return (
    <PageShell>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-flare">Operations</p>
          <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight">Admin console</h1>
          <p className="mt-1.5 text-sm text-mist">Users, fares, pools and safety reports — one screen.</p>
        </div>
      </div>

      <AdminPanel kpis={kpis} users={userRows} zones={zoneRows} reports={reportRows} pools={poolRows} />
    </PageShell>
  );
}
