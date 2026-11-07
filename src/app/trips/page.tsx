import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { ArrowRight, ArrowUpRight, Luggage, PlaneLanding, PlaneTakeoff, Ticket, UsersRound } from "lucide-react";
import { db } from "@/db";
import { bookings, flights, payments, pools, zones } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { fmtDate, fmtTime, inr } from "@/lib/format";
import { EmptyState, PageShell, Stat, StatusPill } from "@/components/ui";

export const metadata: Metadata = { title: "My trips" };
export const dynamic = "force-dynamic";

export default async function TripsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role === "driver") redirect("/driver");
  if (user.role === "admin") redirect("/admin");

  const rows = await db
    .select({ booking: bookings, flight: flights, zone: zones, pool: pools, payment: payments })
    .from(bookings)
    .innerJoin(flights, eq(bookings.flightId, flights.id))
    .innerJoin(zones, eq(bookings.zoneId, zones.id))
    .leftJoin(pools, eq(bookings.poolId, pools.id))
    .leftJoin(payments, eq(payments.bookingId, bookings.id))
    .where(eq(bookings.passengerId, user.id))
    .orderBy(desc(bookings.createdAt));

  const active = rows.filter((r) => ["pooling", "assigned", "in_ride"].includes(r.booking.status));
  const savings = rows.filter((r) => r.booking.status !== "cancelled").reduce((sum, r) => sum + r.booking.discountInr, 0);
  const completed = rows.filter((r) => r.booking.status === "completed").length;

  return (
    <PageShell>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-flare">Passenger console</p>
          <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight">Hello, {user.name.split(" ")[0]}</h1>
        </div>
        <Link href="/book" className="btn-primary">
          <Ticket className="size-4" /> Book a ride
        </Link>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        <Stat label="Active trips" value={String(active.length)} sub={active.length ? "See OTPs on the trip page" : "Nothing in motion right now"} />
        <Stat label="Pooled savings" value={inr(savings)} sub="Discounts earned from pooling" />
        <Stat label="Rides completed" value={String(completed)} sub="Since you joined FlightPool" />
      </div>

      <div className="mt-10 space-y-4">
        {rows.length === 0 && (
          <EmptyState
            icon={<Ticket className="size-5" />}
            title="No trips yet"
            copy="Verify your next flight and we'll pool you with riders heading your way."
          />
        )}

        {rows.map(({ booking, flight, zone, pool, payment }) => {
          const isArrival = booking.direction === "from_airport";
          const flightTime = isArrival ? flight.arrivesAt : flight.departsAt;
          const unpaid = !payment || payment.status !== "captured";
          return (
            <Link
              key={booking.id}
              href={`/trips/${booking.id}`}
              className="card card-hover group grid gap-5 p-6 sm:grid-cols-[auto_1fr_auto] sm:items-center"
            >
              <div className="flex items-center gap-4">
                <span className="grid size-12 place-items-center rounded-xl border border-line bg-panel text-ice">
                  {isArrival ? <PlaneLanding className="size-5" /> : <PlaneTakeoff className="size-5" />}
                </span>
                <div>
                  <p className="font-mono text-sm font-semibold tracking-wider">{flight.flightNumber}</p>
                  <p className="mt-0.5 text-xs text-mist">{fmtDate(flightTime)} · {fmtTime(flightTime)}</p>
                </div>
              </div>

              <div>
                <p className="text-sm font-medium">
                  {isArrival ? `BLR Airport → ${zone.name}` : `${zone.name} → BLR Airport`}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2.5">
                  <StatusPill status={booking.status} />
                  <span className="inline-flex items-center gap-1 text-[11px] text-mist"><UsersRound className="size-3" /> {booking.seats} seat{booking.seats > 1 ? "s" : ""}</span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-mist"><Luggage className="size-3" /> {booking.luggage}</span>
                  {pool && <span className="font-mono text-[11px] text-mist">{pool.code}</span>}
                  {unpaid && booking.status !== "cancelled" && (
                    <span className="rounded-full border border-flare/25 bg-flare/10 px-2 py-0.5 text-[10px] font-medium text-flare">unpaid</span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-5 sm:flex-col sm:items-end sm:gap-1.5">
                <p className="font-display text-xl font-semibold tabular">
                  {inr(booking.finalAmountInr)}
                  {booking.discountInr > 0 && <span className="ml-2 font-mono text-[11px] font-normal text-mint">−{inr(booking.discountInr)} saved</span>}
                </p>
                <span className="inline-flex items-center gap-1 text-xs text-mist transition-colors group-hover:text-flare">
                  Trip details <ArrowUpRight className="size-3.5" />
                </span>
              </div>
            </Link>
          );
        })}
      </div>

      {rows.length > 0 && (
        <p className="mt-8 flex items-center gap-1.5 text-xs text-mist">
          <ArrowRight className="size-3" /> Your pickup OTP appears on each trip page once a driver is assigned.
        </p>
      )}
    </PageShell>
  );
}
