"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CarFront, CircleDollarSign, LayoutDashboard, MapPin, ShieldCheck, Siren, UsersRound } from "lucide-react";
import type { Flight, PoolRow, Report, Zone } from "@/db/schema";
import { api } from "@/lib/client-api";
import { fmtDate, fmtTime, inr, timeAgo } from "@/lib/format";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/toast";
import { Spinner, Stat, StatusPill } from "@/components/ui";

export interface AdminKpis {
  passengers: number;
  drivers: number;
  activeBookings: number;
  gmvInr: number;
  revenueInr: number;
  openReports: number;
}

export interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  role: "passenger" | "driver" | "admin";
  status: "active" | "suspended";
  createdAt: Date;
}

export interface AdminReportRow {
  report: Report;
  reporterName: string;
  bookingRef: string | null;
}

export interface AdminPoolRow {
  pool: PoolRow;
  flight: Flight;
  zone: Zone;
  driverName: string | null;
  members: number;
}

const TABS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "users", label: "Users", icon: UsersRound },
  { id: "zones", label: "Zones & fares", icon: MapPin },
  { id: "reports", label: "Reports & SOS", icon: Siren },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function AdminPanel({
  kpis,
  users,
  zones,
  reports,
  pools,
  currentUserId,
}: {
  kpis: AdminKpis;
  users: AdminUserRow[];
  zones: Zone[];
  reports: AdminReportRow[];
  pools: AdminPoolRow[];
  currentUserId?: string;
}) {
  const [tab, setTab] = useState<TabId>("overview");

  return (
    <div className="mt-8">
      <div className="flex flex-wrap gap-2">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={cn(
              "inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition-all",
              tab === id ? "border-flare/50 bg-flare/10 text-flare" : "border-line bg-panel/60 text-mist hover:border-[#2c405f] hover:text-white",
            )}
          >
            <Icon className="size-4" /> {label}
            {id === "reports" && kpis.openReports > 0 && (
              <span className="grid size-5 place-items-center rounded-full bg-rose-400 font-mono text-[10px] font-bold text-ink">{kpis.openReports}</span>
            )}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {tab === "overview" && <OverviewTab kpis={kpis} pools={pools} />}
        {tab === "users" && <UsersTab users={users} />}
        {tab === "zones" && <ZonesTab zones={zones} />}
        {tab === "reports" && <ReportsTab reports={reports} />}
      </div>
    </div>
  );
}

function OverviewTab({ kpis, pools }: { kpis: AdminKpis; pools: AdminPoolRow[] }) {
  return (
    <div className="space-y-8">
      <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Passengers" value={String(kpis.passengers)} />
        <Stat label="Drivers" value={String(kpis.drivers)} />
        <Stat label="Active bookings" value={String(kpis.activeBookings)} />
        <Stat label="Captured GMV" value={inr(kpis.gmvInr)} sub="test mode" />
        <Stat label="Platform revenue" value={inr(kpis.revenueInr)} sub="20% take rate" />
        <Stat label="Open reports" value={String(kpis.openReports)} sub="needs triage" />
      </div>

      <div className="card overflow-hidden">
        <div className="border-b border-line bg-panel/60 px-6 py-4">
          <p className="text-sm font-semibold">Pool monitor</p>
          <p className="mt-0.5 text-xs text-mist">Latest pools across the board — formation through completion.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-line font-mono text-[10px] uppercase tracking-[0.18em] text-mist">
                <th className="px-6 py-3 font-medium">Pool</th>
                <th className="px-6 py-3 font-medium">Flight</th>
                <th className="px-6 py-3 font-medium">Zone</th>
                <th className="px-6 py-3 font-medium">Window</th>
                <th className="px-6 py-3 font-medium">Riders</th>
                <th className="px-6 py-3 font-medium">Driver</th>
                <th className="px-6 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {pools.map(({ pool, flight, zone, driverName, members }) => (
                <tr key={pool.id} className="transition-colors hover:bg-white/[0.02]">
                  <td className="px-6 py-3.5 font-mono text-xs text-ice">{pool.code}</td>
                  <td className="px-6 py-3.5 font-mono text-xs">{flight.flightNumber}</td>
                  <td className="px-6 py-3.5">{zone.name}</td>
                  <td className="px-6 py-3.5 font-mono text-xs text-mist">{fmtDate(pool.pickupWindowStart)} {fmtTime(pool.pickupWindowStart)}–{fmtTime(pool.pickupWindowEnd)}</td>
                  <td className="px-6 py-3.5 tabular">{members}/4</td>
                  <td className="px-6 py-3.5 text-[13px]">{driverName ?? <span className="text-mist">—</span>}</td>
                  <td className="px-6 py-3.5"><StatusPill status={pool.status} /></td>
                </tr>
              ))}
              {pools.length === 0 && (
                <tr><td colSpan={7} className="px-6 py-10 text-center text-sm text-mist">No pools yet — they appear as passengers book.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function UsersTab({ users }: { users: AdminUserRow[] }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);

  const toggle = async (u: AdminUserRow) => {
    if (busy) return;
    setBusy(u.id);
    const action = u.status === "active" ? "suspend" : "activate";
    const res = await api(`/api/admin/users/${u.id}`, { method: "POST", body: { action } });
    setBusy(null);
    if (res.error) {
      toast.push(res.error.message, "err");
      return;
    }
    toast.push(`${u.name} ${action === "suspend" ? "suspended" : "reinstated"}.`, "ok");
    router.refresh();
  };

  return (
    <div className="card overflow-hidden">
      <div className="border-b border-line bg-panel/60 px-6 py-4">
        <p className="text-sm font-semibold">Account directory</p>
        <p className="mt-0.5 text-xs text-mist">Suspension is immediate — suspended sessions stop resolving on the next request.</p>
      </div>
      <div className="divide-y divide-line">
        {users.map((u) => (
          <div key={u.id} className="flex flex-wrap items-center gap-4 px-6 py-4">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-line bg-panel font-display text-sm font-semibold text-slate-300">
              {u.name.slice(0, 1)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{u.name}</p>
              <p className="truncate font-mono text-xs text-mist">{u.email}</p>
            </div>
            <span className="w-24 font-mono text-[10px] uppercase tracking-[0.16em] text-mist">
              {u.role === "driver" ? <span className="flex items-center gap-1.5"><CarFront className="size-3.5" /> driver</span> : u.role === "admin" ? <span className="flex items-center gap-1.5"><ShieldCheck className="size-3.5" /> admin</span> : "passenger"}
            </span>
            <span className="w-28"><StatusPill status={u.status} label="Account" /></span>
            {u.role !== "admin" && (
              <button onClick={() => toggle(u)} disabled={busy === u.id} className={cn("btn-ghost !px-3.5 !py-1.5 text-xs", u.status === "active" && "!border-rose-400/30 !text-rose-300 hover:!bg-rose-400/10")}>
                {busy === u.id ? <Spinner /> : u.status === "active" ? "Suspend" : "Reinstate"}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function ZonesTab({ zones }: { zones: Zone[] }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, { base: string; perKm: string }>>({});
  const [adding, setAdding] = useState(false);

  const draftFor = (z: Zone) => drafts[z.id] ?? { base: String(z.baseFareInr), perKm: String(z.perKmInr) };

  const save = async (z: Zone) => {
    if (busy) return;
    const d = draftFor(z);
    setBusy(z.id);
    const res = await api(`/api/admin/zones/${z.id}`, { method: "PATCH", body: { baseFareInr: Number(d.base), perKmInr: Number(d.perKm) } });
    setBusy(null);
    if (res.error) {
      toast.push(res.error.message, "err");
      return;
    }
    toast.push(`${z.name} fares updated.`, "ok");
    router.refresh();
  };

  const toggleActive = async (z: Zone) => {
    if (busy) return;
    setBusy(z.id + "-active");
    const res = await api(`/api/admin/zones/${z.id}`, { method: "PATCH", body: { active: !z.active } });
    setBusy(null);
    if (res.error) {
      toast.push(res.error.message, "err");
      return;
    }
    toast.push(`${z.name} ${z.active ? "paused" : "re-opened"}.`, "ok");
    router.refresh();
  };

  const addZone = async (form: FormData) => {
    if (busy) return;
    setBusy("new");
    const res = await api("/api/admin/zones", {
      method: "POST",
      body: {
        name: String(form.get("name") ?? ""),
        code: String(form.get("code") ?? ""),
        distanceKm: Number(form.get("distanceKm") ?? 0),
        baseFareInr: Number(form.get("baseFareInr") ?? 0),
        perKmInr: Number(form.get("perKmInr") ?? 0),
      },
    });
    setBusy(null);
    if (res.error) {
      toast.push(res.error.message, "err");
      return;
    }
    toast.push("Zone added to the fare board.", "ok");
    setAdding(false);
    router.refresh();
  };

  return (
    <div className="space-y-5">
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-line bg-panel/60 px-6 py-4">
          <div>
            <p className="text-sm font-semibold">Fare management</p>
            <p className="mt-0.5 text-xs text-mist">Edits apply to new bookings immediately; existing pools keep their locked quotes.</p>
          </div>
          <button onClick={() => setAdding((a) => !a)} className="btn-ghost !px-3.5 !py-1.5 text-xs">{adding ? "Close" : "+ New zone"}</button>
        </div>
        <div className="divide-y divide-line">
          {zones.map((z) => {
            const d = draftFor(z);
            const dirty = Number(d.base) !== z.baseFareInr || Number(d.perKm) !== z.perKmInr;
            return (
              <div key={z.id} className="flex flex-wrap items-center gap-3 px-6 py-4 lg:flex-nowrap">
                <div className="w-44">
                  <p className="text-sm font-medium">{z.name}</p>
                  <p className="font-mono text-[10px] uppercase tracking-widest text-mist">{z.code} · {z.distanceKm} km</p>
                </div>
                <label className="flex items-center gap-2 text-xs text-mist">
                  base ₹
                  <input
                    className="field !w-24 !py-1.5 text-right font-mono"
                    value={d.base}
                    inputMode="numeric"
                    onChange={(e) => setDrafts((s) => ({ ...s, [z.id]: { ...d, base: e.target.value.replace(/\D/g, "") } }))}
                  />
                </label>
                <label className="flex items-center gap-2 text-xs text-mist">
                  per km ₹
                  <input
                    className="field !w-20 !py-1.5 text-right font-mono"
                    value={d.perKm}
                    inputMode="numeric"
                    onChange={(e) => setDrafts((s) => ({ ...s, [z.id]: { ...d, perKm: e.target.value.replace(/\D/g, "") } }))}
                  />
                </label>
                <div className="ml-auto flex items-center gap-2">
                  <button onClick={() => toggleActive(z)} disabled={busy === z.id + "-active"} className="btn-ghost !px-3.5 !py-1.5 text-xs">
                    {busy === z.id + "-active" ? <Spinner /> : z.active ? "Pause zone" : "Re-open"}
                  </button>
                  <button onClick={() => save(z)} disabled={!dirty || busy === z.id} className="btn-primary !px-3.5 !py-1.5 text-xs">
                    {busy === z.id ? <Spinner /> : "Save fares"}
                  </button>
                </div>
                {!z.active && <span className="rounded-full border border-rose-400/25 bg-rose-400/10 px-2 py-0.5 text-[10px] text-rose-300">paused</span>}
              </div>
            );
          })}
        </div>
      </div>

      {adding && (
        <form action={addZone} className="card grid gap-4 p-6 sm:grid-cols-5">
          <label className="text-xs font-medium uppercase tracking-[0.14em] text-mist">
            Name<input name="name" required className="field mt-1.5" placeholder="Bellandur" />
          </label>
          <label className="text-xs font-medium uppercase tracking-[0.14em] text-mist">
            Code<input name="code" required className="field mt-1.5 font-mono uppercase" placeholder="BELL" maxLength={8} />
          </label>
          <label className="text-xs font-medium uppercase tracking-[0.14em] text-mist">
            Distance (km)<input name="distanceKm" required type="number" min={1} max={120} step="0.5" className="field mt-1.5" placeholder="16" />
          </label>
          <label className="text-xs font-medium uppercase tracking-[0.14em] text-mist">
            Base ₹<input name="baseFareInr" required type="number" min={50} max={5000} className="field mt-1.5" placeholder="329" />
          </label>
          <label className="text-xs font-medium uppercase tracking-[0.14em] text-mist">
            Per km ₹<input name="perKmInr" required type="number" min={5} max={100} className="field mt-1.5" placeholder="17" />
          </label>
          <div className="sm:col-span-5">
            <button className="btn-primary text-sm" disabled={busy === "new"}>{busy === "new" ? <Spinner /> : <CircleDollarSign className="size-4" />} Add zone</button>
          </div>
        </form>
      )}
    </div>
  );
}

function ReportsTab({ reports }: { reports: AdminReportRow[] }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);

  const act = async (id: string, action: "investigate" | "resolve") => {
    if (busy) return;
    const note = action === "resolve" ? window.prompt("Resolution note (shared with the rider):") ?? "" : undefined;
    if (action === "resolve" && note == null) return;
    setBusy(id);
    const res = await api(`/api/admin/reports/${id}`, { method: "POST", body: { action, note } });
    setBusy(null);
    if (res.error) {
      toast.push(res.error.message, "err");
      return;
    }
    toast.push(action === "resolve" ? "Report resolved." : "Marked as investigating.", "ok");
    router.refresh();
  };

  return (
    <div className="space-y-3.5">
      {reports.length === 0 && (
        <div className="card px-6 py-12 text-center text-sm text-mist">No reports on file — the skies are calm.</div>
      )}
      {reports.map(({ report, reporterName, bookingRef }) => (
        <div key={report.id} className="card p-5">
          <div className="flex flex-wrap items-center gap-3">
            <span className={cn("grid size-9 place-items-center rounded-xl border", report.type === "sos" ? "border-rose-400/40 bg-rose-400/10 text-rose-300" : "border-line bg-panel text-ice")}>
              <Siren className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">
                <span className="font-mono text-[11px] uppercase tracking-widest text-mist">{report.type.replace("_", " ")}</span>
                <span className="mx-2 text-mist">·</span> {reporterName}
              </p>
              <p className="mt-0.5 text-[11px] text-mist">
                {timeAgo(report.createdAt)} {bookingRef ? `· booking ${bookingRef}` : ""}
              </p>
            </div>
            <StatusPill status={report.status} />
          </div>
          <p className="mt-3 rounded-lg border border-line bg-ink/40 px-4 py-3 text-[13px] leading-relaxed text-slate-200">{report.message}</p>
          {report.resolutionNote && (
            <p className="mt-2 rounded-lg border border-mint/20 bg-mint/[0.06] px-4 py-2.5 text-xs text-mint">
              Resolution: {report.resolutionNote}
            </p>
          )}
          {report.status !== "resolved" && (
            <div className="mt-3.5 flex gap-2">
              {report.status === "open" && (
                <button onClick={() => act(report.id, "investigate")} disabled={busy === report.id} className="btn-ghost !px-3.5 !py-1.5 text-xs">
                  {busy === report.id ? <Spinner /> : "Start investigating"}
                </button>
              )}
              <button onClick={() => act(report.id, "resolve")} disabled={busy === report.id} className="btn-primary !px-3.5 !py-1.5 text-xs">
                {busy === report.id ? <Spinner /> : "Resolve"}
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
