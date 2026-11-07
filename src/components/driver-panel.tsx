"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  CheckCircle2,
  CircleDashed,
  Clock,
  KeyRound,
  Luggage,
  MapPin,
  PlaneLanding,
  PlaneTakeoff,
  Radio,
  UsersRound,
} from "lucide-react";
import type { Flight, PoolRow, Zone } from "@/db/schema";
import { api } from "@/lib/client-api";
import { fmtDate, fmtTime } from "@/lib/format";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/toast";
import { Spinner, StatusPill } from "@/components/ui";

export interface MemberView {
  id: string;
  name: string;
  seats: number;
  luggage?: number;
}

export interface DriverPoolView {
  pool: PoolRow;
  flight: Flight;
  zone: Zone;
  members: MemberView[];
  usedSeats?: number;
}

export function DriverPanel({
  initiallyOnline,
  seatCapacity,
  current,
  available,
  recent,
}: {
  profileId: string;
  initiallyOnline: boolean;
  seatCapacity: number;
  current: DriverPoolView | null;
  available: DriverPoolView[];
  recent: DriverPoolView[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [online, setOnline] = useState(initiallyOnline);
  const [busy, setBusy] = useState<string | null>(null);
  const [otp, setOtp] = useState("");

  const act = async (key: string, fn: () => Promise<{ error?: { message: string } }>, okMsg: string) => {
    if (busy) return;
    setBusy(key);
    const res = await fn();
    setBusy(null);
    if (res.error) {
      toast.push(res.error.message, "err");
      return;
    }
    toast.push(okMsg, "ok");
    router.refresh();
  };

  const toggleOnline = () =>
    act("online", async () => {
      const res = await api("/api/driver/status", { method: "POST", body: { isOnline: !online } });
      if (!res.error) setOnline(!online);
      return res;
    }, !online ? "You're online — pools can be assigned to you." : "You're offline.");

  const inputCls =
    "w-full rounded-xl border border-line bg-ink/60 px-4 py-3 text-center font-mono text-2xl tracking-[0.4em] text-flare outline-none focus:border-flare/60";

  return (
    <div className="mt-10 grid gap-6 lg:grid-cols-[1fr_1.4fr]">
      {/* Left: status + current ride */}
      <div className="space-y-6">
        <div className="card flex items-center justify-between p-5">
          <div className="flex items-center gap-3">
            <span className={cn("grid size-10 place-items-center rounded-xl border", online ? "border-mint/40 bg-mint/10 text-mint" : "border-line bg-panel text-mist")}>
              <Radio className="size-4.5" />
            </span>
            <div>
              <p className="text-sm font-semibold">{online ? "You're online" : "You're offline"}</p>
              <p className="text-xs text-mist">{online ? "Open pools appear on the right" : "Go online to accept pools"}</p>
            </div>
          </div>
          <button
            onClick={toggleOnline}
            disabled={busy === "online"}
            className={cn("relative h-7 w-12 rounded-full border transition-colors", online ? "border-mint/50 bg-mint/25" : "border-line bg-panel")}
            aria-label="Toggle availability"
          >
            <span className={cn("absolute top-0.5 size-5.5 rounded-full transition-all", online ? "left-[calc(100%-1.5rem)] bg-mint" : "left-1 bg-mist")} />
          </button>
        </div>

        <AnimatePresence mode="wait">
          {current ? (
            <motion.div key={current.pool.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="card overflow-hidden">
              <div className="flex items-center justify-between border-b border-line bg-flare/[0.07] px-5 py-4">
                <p className="text-sm font-semibold">Current assignment</p>
                <StatusPill status={current.pool.status} />
              </div>
              <div className="space-y-4 px-5 py-5">
                <div className="flex items-center gap-3">
                  {current.pool.direction === "from_airport" ? <PlaneLanding className="size-4 text-ice" /> : <PlaneTakeoff className="size-4 text-flare" />}
                  <div className="flex-1">
                    <p className="font-mono text-sm font-semibold">{current.flight.flightNumber} · {current.zone.name}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-mist">
                      <Clock className="size-3" /> {fmtDate(current.pool.pickupWindowStart)} · {fmtTime(current.pool.pickupWindowStart)}–{fmtTime(current.pool.pickupWindowEnd)}
                    </p>
                  </div>
                  <span className="rounded-lg border border-line bg-ink/50 px-2.5 py-1 font-mono text-[11px] text-ice">{current.pool.code}</span>
                </div>

                <div className="space-y-1.5">
                  {current.members.map((m) => (
                    <div key={m.id} className="flex items-center justify-between rounded-lg border border-line bg-panel/60 px-3.5 py-2 text-[13px]">
                      <span className="flex items-center gap-2">
                        <span className="grid size-6 place-items-center rounded-md bg-white/5 font-display text-[10px] font-semibold">{m.name[0]}</span>
                        {m.name}
                      </span>
                      <span className="flex items-center gap-3 text-[11px] text-mist">
                        <span className="flex items-center gap-1"><UsersRound className="size-3" /> {m.seats}</span>
                        {typeof m.luggage === "number" && <span className="flex items-center gap-1"><Luggage className="size-3" /> {m.luggage}</span>}
                      </span>
                    </div>
                  ))}
                </div>

                {current.pool.status === "assigned" && (
                  <div>
                    <label className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-mist">
                      <KeyRound className="size-3" /> Rider OTP
                    </label>
                    <input className={cn(inputCls, "mt-2")} placeholder="••••••" maxLength={6} inputMode="numeric" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} />
                    <button
                      disabled={otp.length !== 6 || busy === "start"}
                      onClick={() => act("start", () => api(`/api/driver/pools/${current.pool.id}`, { method: "POST", body: { action: "start", otp } }), "OTP verified — ride started.")}
                      className="btn-primary mt-3 w-full"
                    >
                      {busy === "start" ? <Spinner /> : <KeyRound className="size-4" />} Verify OTP & start ride
                    </button>
                    <p className="mt-2 text-center text-[11px] text-mist">Ask any rider in the pool for the 6-digit code shown in their app.</p>
                  </div>
                )}

                {current.pool.status === "active" && (
                  <button
                    disabled={busy === "complete"}
                    onClick={() => act("complete", () => api(`/api/driver/pools/${current.pool.id}`, { method: "POST", body: { action: "complete" } }), "Ride completed — payout credited to your ledger.")}
                    className="btn-primary w-full"
                  >
                    {busy === "complete" ? <Spinner /> : <CheckCircle2 className="size-4" />} Complete drop-off
                  </button>
                )}
              </div>
            </motion.div>
          ) : (
            <motion.div key="idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="card flex flex-col items-center gap-2.5 px-6 py-10 text-center">
              <CircleDashed className="size-7 text-mist" />
              <p className="text-sm font-medium">No active assignment</p>
              <p className="max-w-xs text-xs text-mist">Accept a forming pool from the board — you can run one ride at a time.</p>
            </motion.div>
          )}
        </AnimatePresence>

        {recent.length > 0 && (
          <div className="card p-5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-mist">Recent completed</p>
            <div className="mt-3 space-y-2">
              {recent.map((r) => (
                <div key={r.pool.id} className="flex items-center justify-between text-[13px]">
                  <span className="flex items-center gap-2 text-slate-300">
                    <CheckCircle2 className="size-3.5 text-mint" />
                    <span className="font-mono">{r.flight.flightNumber}</span> · {r.zone.name}
                  </span>
                  <span className="text-xs text-mist">{r.pool.completedAt ? fmtDate(r.pool.completedAt) : ""}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Right: open pools board */}
      <div className="card overflow-hidden self-start">
        <div className="flex items-center justify-between border-b border-line bg-panel/60 px-5 py-4">
          <p className="text-sm font-semibold">Open pools — passengers waiting</p>
          <span className="inline-flex items-center gap-1.5 text-[11px] text-mint"><span className="size-1.5 rounded-full bg-mint animate-pulse-dot" /> live</span>
        </div>
        {available.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
            <CircleDashed className="size-6 text-mist" />
            <p className="text-sm font-medium">No pools forming right now</p>
            <p className="max-w-xs text-xs text-mist">New pools appear as soon as passengers book a flight + zone combination.</p>
          </div>
        ) : (
          <div className="divide-y divide-line">
            {available.map(({ pool, flight, zone, usedSeats = 0 }) => {
              const seats = usedSeats;
              const tooBig = seats > seatCapacity;
              const blocked = Boolean(current) || !online || tooBig;
              return (
                <div key={pool.id} className="flex items-center gap-4 px-5 py-4">
                  <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl border", pool.direction === "from_airport" ? "border-ice/30 bg-ice/10 text-ice" : "border-flare/30 bg-flare/10 text-flare")}>
                    {pool.direction === "from_airport" ? <PlaneLanding className="size-4" /> : <PlaneTakeoff className="size-4" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      <span className="font-mono">{flight.flightNumber}</span>
                      <span className="mx-1.5 text-mist">→</span>
                      <span className="inline-flex items-center gap-1"><MapPin className="size-3 text-mist" />{zone.name}</span>
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-mist">
                      <span className="flex items-center gap-1"><Clock className="size-3" /> {fmtTime(pool.pickupWindowStart)}–{fmtTime(pool.pickupWindowEnd)}</span>
                      <span className="flex items-center gap-1"><UsersRound className="size-3" /> {seats} seat{seats === 1 ? "" : "s"}</span>
                      <span className="font-mono text-ice/80">{pool.code}</span>
                    </p>
                  </div>
                  <button
                    disabled={blocked || busy === pool.id}
                    onClick={() => act(pool.id, () => api(`/api/driver/pools/${pool.id}`, { method: "POST", body: { action: "accept" } }), `Pool ${pool.code} accepted — riders notified.`)}
                    className="btn-ghost shrink-0 !px-4 !py-2 text-[13px]"
                  >
                    {busy === pool.id ? <Spinner /> : "Accept"}
                  </button>
                </div>
              );
            })}
          </div>
        )}
        <p className="border-t border-line px-5 py-3 text-[11px] text-mist">
          {Boolean(current) ? "Finish your current ride to accept another pool." : !online ? "Go online to accept pools." : "Disabled rows exceed your vehicle capacity."}
        </p>
      </div>
    </div>
  );
}
