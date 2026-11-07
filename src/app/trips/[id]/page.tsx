import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, eq, ne } from "drizzle-orm";
import {
  ArrowLeft,
  CarFront,
  KeyRound,
  Luggage,
  MapPin,
  Phone,
  PlaneLanding,
  PlaneTakeoff,
  Receipt,
  Star,
  UsersRound,
} from "lucide-react";
import { db } from "@/db";
import { bookings, driverProfiles, flights, payments, pools, users, zones } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { fmtDate, fmtTime, inr } from "@/lib/format";
import { PageShell, StatusPill } from "@/components/ui";
import { PayButton } from "@/components/pay-button";
import { CancelTripButton, ReportDialog } from "@/components/trip-actions";

export const metadata: Metadata = { title: "Trip details" };
export const dynamic = "force-dynamic";

const TIMELINE = ["Pool forming", "Driver assigned", "In ride", "Completed"] as const;
const STATUS_STEP: Record<string, number> = { pooling: 0, assigned: 1, in_ride: 2, completed: 3 };

export default async function TripDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [row] = await db
    .select({ booking: bookings, flight: flights, zone: zones, pool: pools, payment: payments })
    .from(bookings)
    .innerJoin(flights, eq(bookings.flightId, flights.id))
    .innerJoin(zones, eq(bookings.zoneId, zones.id))
    .leftJoin(pools, eq(bookings.poolId, pools.id))
    .leftJoin(payments, eq(payments.bookingId, bookings.id))
    .where(eq(bookings.id, id))
    .limit(1);

  if (!row) notFound();
  const { booking, flight, zone, pool, payment } = row;

  const isOwner = booking.passengerId === user.id;
  const isAdmin = user.role === "admin";
  const isPoolDriver = pool?.driverId === user.id;
  if (!isOwner && !isAdmin && !isPoolDriver) redirect("/trips");

  let driver: { name: string; phone: string | null; vehicleModel: string; vehiclePlate: string; rating: string } | null = null;
  let members: { id: string; name: string; seats: number }[] = [];
  if (pool) {
    if (pool.driverId) {
      const [d] = await db
        .select({ name: users.name, phone: users.phone, vehicleModel: driverProfiles.vehicleModel, vehiclePlate: driverProfiles.vehiclePlate, rating: driverProfiles.rating })
        .from(users)
        .innerJoin(driverProfiles, eq(driverProfiles.userId, users.id))
        .where(eq(users.id, pool.driverId))
        .limit(1);
      driver = d ?? null;
    }
    const memberRows = await db
      .select({ id: bookings.id, name: users.name, seats: bookings.seats })
      .from(bookings)
      .innerJoin(users, eq(bookings.passengerId, users.id))
      .where(and(eq(bookings.poolId, pool.id), ne(bookings.status, "cancelled")));
    members = memberRows;
  }

  const isArrival = booking.direction === "from_airport";
  const flightTime = isArrival ? flight.arrivesAt : flight.departsAt;
  const step = booking.status === "cancelled" ? -1 : (STATUS_STEP[booking.status] ?? 0);
  const showOtp = Boolean(pool?.otp && (booking.status === "assigned" || booking.status === "in_ride"));
  const paid = payment?.status === "captured";
  const cancellable = booking.status === "pooling" || booking.status === "assigned";

  return (
    <PageShell className="max-w-4xl">
      <Link href="/trips" className="inline-flex items-center gap-1.5 text-sm text-mist transition-colors hover:text-flare">
        <ArrowLeft className="size-4" /> All trips
      </Link>

      {/* Boarding-pass card */}
      <div className="card mt-5 overflow-hidden !rounded-2xl">
        <div className="flex flex-wrap items-center justify-between gap-4 bg-gradient-to-r from-flare/12 via-panel to-panel px-7 py-6">
          <div className="flex items-center gap-4">
            <span className="grid size-12 place-items-center rounded-xl border border-flare/30 bg-flare/10 text-flare">
              {isArrival ? <PlaneLanding className="size-5" /> : <PlaneTakeoff className="size-5" />}
            </span>
            <div>
              <p className="font-display text-xl font-semibold">
                {isArrival ? `BLR → ${zone.code}` : `${zone.code} → BLR`}
              </p>
              <p className="mt-0.5 font-mono text-xs text-mist">
                {booking.reference} · {flight.flightNumber} · {fmtDate(flightTime)} {fmtTime(flightTime)}
              </p>
            </div>
          </div>
          <StatusPill status={booking.status} />
        </div>

        {/* Timeline */}
        {step >= 0 && (
          <div className="border-y border-line px-7 py-5">
            <div className="flex items-center">
              {TIMELINE.map((label, i) => (
                <div key={label} className="flex flex-1 items-center last:flex-none">
                  <div className="flex flex-col items-center gap-1.5">
                    <span className={`grid size-6 place-items-center rounded-full border font-mono text-[10px] ${i <= step ? "border-mint/60 bg-mint/15 text-mint" : "border-line text-mist"}`}>
                      {i + 1}
                    </span>
                    <span className={`whitespace-nowrap text-[10px] ${i <= step ? "text-white" : "text-mist"}`}>{label}</span>
                  </div>
                  {i < TIMELINE.length - 1 && <div className={`mx-2 mb-4 h-px flex-1 ${i < step ? "bg-mint/50" : "bg-line"}`} />}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid gap-0 lg:grid-cols-[1.35fr_1fr]">
          {/* Left column */}
          <div className="space-y-6 border-b border-line px-7 py-7 lg:border-b-0 lg:border-r">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-line bg-ink/40 p-4">
                <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-mist"><MapPin className="size-3" /> {isArrival ? "Drop zone" : "Pickup zone"}</p>
                <p className="mt-2 font-display text-base font-semibold">{zone.name}</p>
                <p className="mt-0.5 text-xs text-mist">{zone.distanceKm} km · {zone.city}</p>
              </div>
              <div className="rounded-xl border border-line bg-ink/40 p-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-mist">Pickup window</p>
                {pool ? (
                  <>
                    <p className="mt-2 font-display text-base font-semibold tabular">{fmtTime(pool.pickupWindowStart)} – {fmtTime(pool.pickupWindowEnd)}</p>
                    <p className="mt-0.5 text-xs text-mist">{fmtDate(pool.pickupWindowStart)} · {pool.code}</p>
                  </>
                ) : (
                  <p className="mt-2 text-sm text-mist">—</p>
                )}
              </div>
            </div>

            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-mist">Your pool ({members.length} rider{members.length === 1 ? "" : "s"})</p>
              <div className="mt-3 space-y-2">
                {members.map((m) => (
                  <div key={m.id} className="flex items-center justify-between rounded-lg border border-line bg-panel/60 px-4 py-2.5 text-sm">
                    <span className="flex items-center gap-2.5">
                      <span className={`grid size-7 place-items-center rounded-lg font-display text-[11px] font-semibold ${m.name === user.name ? "bg-flare/20 text-flare" : "bg-white/5 text-slate-300"}`}>
                        {m.name.slice(0, 1)}
                      </span>
                      {m.name === user.name ? "You" : m.name}
                    </span>
                    <span className="flex items-center gap-1 text-xs text-mist"><UsersRound className="size-3" /> {m.seats}</span>
                  </div>
                ))}
                {members.length > 0 && members.length < 4 && booking.status === "pooling" && (
                  <p className="pt-1 text-[11px] text-mist">If more riders on {flight.flightNumber} choose {zone.name}, everyone&rsquo;s fare drops automatically.</p>
                )}
              </div>
            </div>

            {driver && (
              <div className="rounded-xl border border-flare/25 bg-flare/[0.06] p-5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-flare">Your driver</p>
                <div className="mt-3 flex flex-wrap items-center gap-4">
                  <span className="grid size-12 place-items-center rounded-xl bg-flare/15 font-display text-lg font-semibold text-flare">
                    {driver.name.slice(0, 1)}
                  </span>
                  <div className="flex-1">
                    <p className="font-semibold">{driver.name}</p>
                    <p className="mt-0.5 flex items-center gap-2 text-xs text-mist">
                      <CarFront className="size-3.5" /> {driver.vehicleModel} · <span className="font-mono">{driver.vehiclePlate}</span>
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="flex items-center gap-1 text-sm font-semibold"><Star className="size-3.5 fill-flare text-flare" /> {driver.rating}</p>
                    {driver.phone && <p className="mt-1 flex items-center gap-1 text-xs text-mist"><Phone className="size-3" /> {driver.phone}</p>}
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center gap-3 text-xs text-mist">
              <Luggage className="size-4" /> {booking.luggage} check-in bag{booking.luggage === 1 ? "" : "s"} declared · Boot space shared with the pool
            </div>
          </div>

          {/* Right column — OTP + fare */}
          <div className="relative flex flex-col gap-6 px-7 py-7">
            {showOtp ? (
              <div className="rounded-xl border border-dashed border-flare/50 bg-flare/[0.06] p-5 text-center">
                <p className="flex items-center justify-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-flare">
                  <KeyRound className="size-3.5" /> Pickup OTP
                </p>
                <p className="mt-3 font-mono text-4xl font-bold tracking-[0.35em] tabular">
                  {pool!.otp!.split("").join(" ")}
                </p>
                <p className="mt-3 text-[11px] leading-relaxed text-mist">
                  Share this with your driver at pickup. The ride starts only when they enter it correctly.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-line bg-ink/40 p-5 text-center">
                <KeyRound className="mx-auto size-5 text-mist" />
                <p className="mt-2.5 text-sm font-medium">{booking.status === "pooling" ? "OTP unlocks at assignment" : booking.status === "completed" ? "Ride wrapped up" : "No OTP for this trip"}</p>
                <p className="mt-1 text-[11px] text-mist">
                  {booking.status === "pooling" ? "Once a driver accepts this pool, your 6-digit pickup code appears here." : booking.status === "completed" ? "Thanks for pooling — see you on the next flight." : "This booking is no longer active."}
                </p>
              </div>
            )}

            <div className="rounded-xl border border-line bg-panel/60 p-5">
              <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-mist"><Receipt className="size-3.5" /> Fare ledger</p>
              <dl className="mt-3.5 space-y-2 text-sm">
                <div className="flex justify-between"><dt className="text-mist">Base ({booking.seats} × seat)</dt><dd className="tabular">{inr(booking.baseAmountInr)}</dd></div>
                <div className="flex justify-between">
                  <dt className="text-mist">Pool discount {booking.discountBps > 0 ? `(${booking.discountBps / 100}%)` : ""}</dt>
                  <dd className={`tabular ${booking.discountInr > 0 ? "text-mint" : "text-mist"}`}>{booking.discountInr > 0 ? `−${inr(booking.discountInr)}` : "—"}</dd>
                </div>
                <div className="flex justify-between border-t border-line pt-2.5 font-semibold">
                  <dt>Total</dt><dd className="font-display text-lg text-flare tabular">{inr(booking.finalAmountInr)}</dd>
                </div>
              </dl>
              <div className="mt-4">
                {paid ? (
                  <div className="rounded-lg border border-mint/25 bg-mint/10 px-3.5 py-2.5 text-center">
                    <p className="text-xs font-medium text-mint">Paid · {payment!.orderRef}</p>
                    <p className="mt-0.5 font-mono text-[10px] text-mist">captured {fmtDate(payment!.capturedAt)} {fmtTime(payment!.capturedAt)} · test mode</p>
                  </div>
                ) : booking.status !== "cancelled" ? (
                  <PayButton bookingId={booking.id} amountInr={booking.finalAmountInr} reference={booking.reference} label={`Pay ${inr(booking.finalAmountInr)}`} className="btn-primary w-full !py-3" />
                ) : null}
              </div>
            </div>

            {isOwner && (
              <div className="mt-auto flex flex-wrap gap-2.5">
                <ReportDialog bookingId={booking.id} />
                {cancellable && <CancelTripButton bookingId={booking.id} />}
              </div>
            )}
          </div>
        </div>
      </div>
    </PageShell>
  );
}
