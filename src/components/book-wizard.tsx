"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CircleAlert,
  Luggage as LuggageIcon,
  Minus,
  PlaneLanding,
  PlaneTakeoff,
  Plus,
  Radar,
  UsersRound,
} from "lucide-react";
import type { Flight, PoolRow, Booking, Zone } from "@/db/schema";
import { api } from "@/lib/client-api";
import { fmtDate, fmtTime, inr } from "@/lib/format";
import { pickupWindowFor, quoteForZone } from "@/lib/pricing";
import { cn } from "@/lib/cn";
import { PayButton } from "@/components/pay-button";
import { Spinner } from "@/components/ui";

const EASE = [0.22, 1, 0.36, 1] as const;
const STEPS = ["Flight", "Riders", "Zone", "Review"] as const;

interface CreateResult {
  booking: Booking;
  pool: PoolRow;
  memberCount: number;
  matched: boolean;
}

export function BookWizard({
  zones,
  flights,
  initialZoneId,
}: {
  zones: Zone[];
  flights: Flight[];
  initialZoneId?: string;
}) {
  const [step, setStep] = useState(0);
  const [flightInput, setFlightInput] = useState("");
  const [flight, setFlight] = useState<Flight | null>(null);
  const [flightError, setFlightError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [seats, setSeats] = useState(1);
  const [luggage, setLuggage] = useState(1);
  const [zone, setZone] = useState<Zone | null>(zones.find((z) => z.id === initialZoneId) ?? null);
  const [phase, setPhase] = useState<"idle" | "searching" | "done">("idle");
  const [result, setResult] = useState<CreateResult | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);

  const direction = flight?.direction === "arrival" ? "from_airport" : "to_airport";

  const quote = useMemo(() => (zone ? quoteForZone(zone, seats) : null), [zone, seats]);

  const window = useMemo(() => {
    if (!flight || !zone) return null;
    return pickupWindowFor({ direction, flightDepartsAt: new Date(flight.departsAt), flightArrivesAt: new Date(flight.arrivesAt), distanceKm: Number(zone.distanceKm) });
  }, [flight, zone, direction]);

  const verifyFlight = async (value?: string) => {
    const number = (value ?? flightInput).trim();
    if (!number) return;
    setVerifying(true);
    setFlightError(null);
    const res = await api<{ flight: Flight }>(`/api/flights?number=${encodeURIComponent(number)}`);
    setVerifying(false);
    if (res.error) {
      setFlightError(res.error.message);
      setFlight(null);
      return;
    }
    setFlight(res.data!.flight as Flight);
    setFlightError(null);
  };

  const createBooking = async () => {
    if (!flight || !zone || phase === "searching") return;
    setPhase("searching");
    setCreateError(null);
    const started = Date.now();
    const res = await api<CreateResult>("/api/bookings", {
      method: "POST",
      body: { flightId: flight.id, zoneId: zone.id, seats, luggage },
    });
    // Keep the radar visible for a beat even on fast responses — it reads as work.
    const elapsed = Date.now() - started;
    await new Promise((r) => setTimeout(r, Math.max(0, 1800 - elapsed)));
    if (res.error) {
      setCreateError(res.error.message);
      setPhase("idle");
      return;
    }
    setResult(res.data!);
    setPhase("done");
  };

  const panel = (key: string, children: ReactNode) => (
    <motion.div
      key={key}
      initial={{ opacity: 0, x: 26 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -26 }}
      transition={{ duration: 0.4, ease: EASE }}
    >
      {children}
    </motion.div>
  );

  if (phase === "searching" || phase === "done") {
    return (
      <div className="card mx-auto max-w-2xl overflow-hidden">
        {phase === "searching" ? (
          <div className="flex flex-col items-center gap-6 px-8 py-20 text-center">
            <div className="relative grid size-28 place-items-center">
              <span className="absolute inset-0 rounded-full border border-flare/40 animate-radar" />
              <span className="absolute inset-0 rounded-full border border-flare/30 animate-radar" style={{ animationDelay: "0.8s" }} />
              <Radar className="size-9 text-flare" />
            </div>
            <div>
              <p className="font-display text-xl font-semibold">Scanning pools on your flight…</p>
              <p className="mt-1.5 font-mono text-xs text-mist">
                {flight?.flightNumber} · zone {zone?.code} · window {window ? `${fmtTime(window.start)}–${fmtTime(window.end)}` : ""}
              </p>
            </div>
          </div>
        ) : (
          result && (
            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }} className="px-8 py-10">
              <div className="flex flex-col items-center text-center">
                <motion.span initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 260, damping: 16 }}>
                  <CheckCircle2 className="size-12 text-mint" />
                </motion.span>
                <h2 className="mt-4 font-display text-2xl font-semibold">
                  {result.memberCount > 1 ? `You're pooled with ${result.memberCount - 1} other rider${result.memberCount > 2 ? "s" : ""}` : "Your private pool is open"}
                </h2>
                <p className="mt-2 max-w-md text-sm text-mist">
                  {result.memberCount > 1
                    ? "Matched on flight + zone. Everyone's fare was re-priced with the pool discount."
                    : "You're first in this pool — if another rider on your flight joins your zone, both fares drop automatically."}
                </p>
              </div>

              <div className="mt-8 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-line bg-ink/40 p-4 text-center">
                  <p className="text-[10px] uppercase tracking-[0.18em] text-mist">Pool</p>
                  <p className="mt-1 font-mono text-sm text-ice">{result.pool.code}</p>
                </div>
                <div className="rounded-xl border border-line bg-ink/40 p-4 text-center">
                  <p className="text-[10px] uppercase tracking-[0.18em] text-mist">Booking ref</p>
                  <p className="mt-1 font-mono text-sm text-ice">{result.booking.reference}</p>
                </div>
                <div className="rounded-xl border border-line bg-ink/40 p-4 text-center">
                  <p className="text-[10px] uppercase tracking-[0.18em] text-mist">Your fare</p>
                  <p className="mt-1 font-display text-sm font-semibold text-flare tabular">
                    {inr(result.booking.finalAmountInr)}
                    {result.booking.discountInr > 0 && (
                      <span className="ml-1.5 font-mono text-[11px] text-mint">−{inr(result.booking.discountInr)}</span>
                    )}
                  </p>
                </div>
              </div>

              <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <PayButton
                  bookingId={result.booking.id}
                  amountInr={result.booking.finalAmountInr}
                  reference={result.booking.reference}
                  label={`Pay ${inr(result.booking.finalAmountInr)}`}
                />
                <Link href={`/trips/${result.booking.id}`} className="btn-ghost">
                  View trip & OTP <ArrowRight className="size-4" />
                </Link>
              </div>
              <p className="mt-4 text-center text-xs text-mist">You can also pay later from the trip page — the OTP needs no payment to display.</p>
            </motion.div>
          )
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      {/* Progress */}
      <div className="mb-8 flex items-center gap-2">
        {STEPS.map((label, i) => (
          <div key={label} className="flex flex-1 items-center gap-2">
            <div className={cn("grid size-7 shrink-0 place-items-center rounded-full border font-mono text-[11px] transition-colors", i <= step ? "border-flare/60 bg-flare/15 text-flare" : "border-line text-mist")}>
              {i + 1}
            </div>
            <span className={cn("hidden text-xs font-medium sm:block", i <= step ? "text-white" : "text-mist")}>{label}</span>
            {i < STEPS.length - 1 && <div className={cn("h-px flex-1", i < step ? "bg-flare/60" : "bg-line")} />}
          </div>
        ))}
      </div>

      {createError && (
        <p className="mb-5 flex items-center gap-2 rounded-xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-[13px] text-rose-200">
          <CircleAlert className="size-4 shrink-0" /> {createError}
        </p>
      )}

      <AnimatePresence mode="wait">
        {step === 0 &&
          panel("flight", (
            <div className="card p-7 sm:p-9">
              <h2 className="font-display text-xl font-semibold">Which flight are you on?</h2>
              <p className="mt-1.5 text-sm text-mist">We verify it against today&rsquo;s board and set your pickup window automatically.</p>

              <div className="mt-6 flex gap-2.5">
                <input
                  className="field flex-1 font-mono uppercase tracking-wider"
                  placeholder="e.g. 6E-2214"
                  value={flightInput}
                  onChange={(e) => setFlightInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), verifyFlight())}
                />
                <button onClick={() => verifyFlight()} disabled={verifying || !flightInput.trim()} className="btn-ghost shrink-0">
                  {verifying ? <Spinner /> : "Verify"}
                </button>
              </div>
              {flightError && <p className="mt-3 text-[13px] text-rose-300">{flightError}</p>}

              <AnimatePresence>
                {flight && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-5 flex items-center gap-4 rounded-xl border border-mint/25 bg-mint/[0.06] px-5 py-4">
                    {direction === "from_airport" ? <PlaneLanding className="size-6 text-mint" /> : <PlaneTakeoff className="size-6 text-mint" />}
                    <div className="flex-1">
                      <p className="font-mono text-sm font-semibold tracking-wider">
                        {flight.flightNumber} · {flight.airline}
                      </p>
                      <p className="mt-0.5 text-[13px] text-mist">
                        {direction === "from_airport" ? `${flight.remoteCity} → BLR · lands ${fmtTime(flight.arrivesAt)}` : `BLR → ${flight.remoteCity} · departs ${fmtTime(flight.departsAt)}`}
                        {" · "}{flight.terminal}
                      </p>
                    </div>
                    <CheckCircle2 className="size-5 text-mint" />
                  </motion.div>
                )}
              </AnimatePresence>

              <p className="mt-7 text-[11px] font-semibold uppercase tracking-[0.2em] text-mist">Or pick from today&rsquo;s board</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {flights.slice(0, 6).map((f) => (
                  <button
                    key={f.id}
                    onClick={() => { setFlight(f as Flight); setFlightInput(f.flightNumber); setFlightError(null); }}
                    className={cn(
                      "flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors",
                      flight?.id === f.id ? "border-flare/50 bg-flare/10" : "border-line bg-panel/60 hover:border-[#2c405f]",
                    )}
                  >
                    {f.direction === "arrival" ? <PlaneLanding className="size-4 shrink-0 text-ice" /> : <PlaneTakeoff className="size-4 shrink-0 text-flare" />}
                    <span>
                      <span className="block font-mono text-[13px] font-semibold">{f.flightNumber}</span>
                      <span className="block text-[11px] text-mist">
                        {f.direction === "arrival" ? `${f.remoteCode} → BLR · ${fmtTime(f.arrivesAt)}` : `BLR → ${f.remoteCode} · ${fmtTime(f.departsAt)}`}
                      </span>
                    </span>
                  </button>
                ))}
              </div>

              <div className="mt-8 flex justify-end">
                <button onClick={() => setStep(1)} disabled={!flight} className="btn-primary">
                  Continue <ArrowRight className="size-4" />
                </button>
              </div>
            </div>
          ))}

        {step === 1 &&
          panel("riders", (
            <div className="card p-7 sm:p-9">
              <h2 className="font-display text-xl font-semibold">Who&rsquo;s riding?</h2>
              <p className="mt-1.5 text-sm text-mist">Seats you book join the pool together — your fare is per seat.</p>

              <div className="mt-7 grid gap-4 sm:grid-cols-2">
                {(
                  [
                    { label: "Seats", icon: UsersRound, value: seats, set: setSeats, min: 1, max: 4, hint: "Max 4 seats per pool" },
                    { label: "Check-in bags", icon: LuggageIcon, value: luggage, set: setLuggage, min: 0, max: 6, hint: "Helps drivers plan boot space" },
                  ] as const
                ).map(({ label, icon: Icon, value, set, min, max, hint }) => (
                  <div key={label} className="rounded-xl border border-line bg-panel/60 p-5">
                    <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-mist">
                      <Icon className="size-4" /> {label}
                    </p>
                    <div className="mt-4 flex items-center justify-between">
                      <button onClick={() => set(Math.max(min, value - 1))} className="grid size-9 place-items-center rounded-lg border border-line hover:border-[#2c405f] hover:bg-white/5" aria-label={`Decrease ${label}`}>
                        <Minus className="size-4" />
                      </button>
                      <span className="font-display text-3xl font-semibold tabular">{value}</span>
                      <button onClick={() => set(Math.min(max, value + 1))} className="grid size-9 place-items-center rounded-lg border border-line hover:border-[#2c405f] hover:bg-white/5" aria-label={`Increase ${label}`}>
                        <Plus className="size-4" />
                      </button>
                    </div>
                    <p className="mt-3 text-[11px] text-mist">{hint}</p>
                  </div>
                ))}
              </div>

              <div className="mt-8 flex justify-between">
                <button onClick={() => setStep(0)} className="btn-ghost"><ArrowLeft className="size-4" /> Back</button>
                <button onClick={() => setStep(2)} className="btn-primary">Continue <ArrowRight className="size-4" /></button>
              </div>
            </div>
          ))}

        {step === 2 &&
          panel("zone", (
            <div className="card p-7 sm:p-9">
              <h2 className="font-display text-xl font-semibold">
                {direction === "from_airport" ? "Where are you headed?" : "Where should we pick you up?"}
              </h2>
              <p className="mt-1.5 text-sm text-mist">
                Flat zone pricing · {seats} seat{seats > 1 ? "s" : ""} · pool discounts apply on top.
              </p>

              <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
                {zones.map((z) => {
                  const q = quoteForZone(z, seats);
                  const active = zone?.id === z.id;
                  return (
                    <button
                      key={z.id}
                      onClick={() => setZone(z)}
                      className={cn(
                        "group flex items-center justify-between gap-3 rounded-xl border px-4.5 py-4 text-left transition-all sm:px-5",
                        active ? "border-flare/50 bg-flare/10 shadow-[0_0_0_3px_rgba(255,181,69,0.12)]" : "border-line bg-panel/60 hover:border-[#2c405f]",
                      )}
                    >
                      <span>
                        <span className="block text-sm font-semibold">{z.name}</span>
                        <span className="mt-0.5 block font-mono text-[10px] uppercase tracking-widest text-mist">
                          {z.code} · {z.distanceKm} km
                        </span>
                      </span>
                      <span className="text-right">
                        <span className={cn("block font-display text-base font-semibold tabular", active ? "text-flare" : "")}>{inr(q.baseAmountInr)}</span>
                        <span className="block text-[10px] text-mist">for {seats} seat{seats > 1 ? "s" : ""}</span>
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-8 flex justify-between">
                <button onClick={() => setStep(1)} className="btn-ghost"><ArrowLeft className="size-4" /> Back</button>
                <button onClick={() => setStep(3)} disabled={!zone} className="btn-primary">Review ride <ArrowRight className="size-4" /></button>
              </div>
            </div>
          ))}

        {step === 3 &&
          panel("review", (
            <div className="card overflow-hidden">
              <div className="border-b border-line bg-panel/60 px-7 py-5">
                <h2 className="font-display text-xl font-semibold">Review & pool</h2>
                <p className="mt-1 text-sm text-mist">One last look before the matcher runs.</p>
              </div>
              <div className="px-7 py-6">
                <dl className="space-y-3.5 text-sm">
                  {[
                    ["Flight", flight ? `${flight.flightNumber} · ${flight.airline}` : "—"],
                    [
                      "Route",
                      flight
                        ? direction === "from_airport"
                          ? `BLR airport → ${zone?.name} (${fmtDate(flight.arrivesAt)} ${fmtTime(flight.arrivesAt)})`
                          : `${zone?.name} → BLR airport (dep ${fmtDate(flight.departsAt)} ${fmtTime(flight.departsAt)})`
                        : "—",
                    ],
                    ["Pickup window", window ? `${fmtDate(window.start)} · ${fmtTime(window.start)} – ${fmtTime(window.end)}` : "—"],
                    ["Riders", `${seats} seat${seats > 1 ? "s" : ""} · ${luggage} bag${luggage === 1 ? "" : "s"}`],
                  ].map(([k, v]) => (
                    <div key={k} className="flex items-start justify-between gap-6">
                      <dt className="text-mist">{k}</dt>
                      <dd className="text-right font-medium">{v}</dd>
                    </div>
                  ))}
                </dl>

                <div className="mt-6 rounded-xl border border-dashed border-line bg-ink/40 px-5 py-4">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-mist">Base fare ({seats} × seat)</span>
                    <span className="tabular">{quote ? inr(quote.baseAmountInr) : "—"}</span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-sm">
                    <span className="text-mist">Pool discount</span>
                    <span className="text-mist">applied at match</span>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
                    <span className="font-semibold">Due today (before discount)</span>
                    <span className="font-display text-lg font-semibold text-flare tabular">{quote ? inr(quote.baseAmountInr) : "—"}</span>
                  </div>
                </div>

                <div className="mt-7 flex items-center justify-between">
                  <button onClick={() => setStep(2)} className="btn-ghost"><ArrowLeft className="size-4" /> Back</button>
                  <button onClick={createBooking} className="btn-primary !px-8 !py-3.5 text-base">
                    <Radar className="size-4" /> Find my pool
                  </button>
                </div>
              </div>
            </div>
          ))}
      </AnimatePresence>
    </div>
  );
}
