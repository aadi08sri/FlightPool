"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Siren, X, XCircle } from "lucide-react";
import { api } from "@/lib/client-api";
import { useToast } from "@/components/toast";
import { Spinner } from "@/components/ui";

export function CancelTripButton({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const cancel = async () => {
    if (busy || !window.confirm("Cancel this booking? If your pool re-prices, co-riders keep their discount automatically.")) return;
    setBusy(true);
    const res = await api(`/api/bookings/${bookingId}/cancel`, { method: "POST", body: {} });
    setBusy(false);
    if (res.error) {
      toast.push(res.error.message, "err");
      return;
    }
    toast.push("Booking cancelled — pool re-priced", "ok");
    router.refresh();
  };

  return (
    <button onClick={cancel} disabled={busy} className="btn-ghost !border-rose-400/30 !text-rose-300 hover:!bg-rose-400/10">
      {busy ? <Spinner /> : <XCircle className="size-4" />} Cancel booking
    </button>
  );
}

const REPORT_TYPES = [
  { value: "sos", label: "SOS — I need help now" },
  { value: "safety", label: "Safety concern" },
  { value: "delay", label: "Delay / no-show" },
  { value: "fare_dispute", label: "Fare dispute" },
  { value: "other", label: "Something else" },
] as const;

export function ReportDialog({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [type, setType] = useState<string>("sos");
  const [message, setMessage] = useState("");

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    const res = await api("/api/reports", { method: "POST", body: { type, message, bookingId } });
    setBusy(false);
    if (res.error) {
      toast.push(res.error.message, "err");
      return;
    }
    toast.push(type === "sos" ? "SOS raised — ops has been notified with your trip context." : "Report filed with operations.");
    setOpen(false);
    setMessage("");
    router.refresh();
  };

  return (
    <>
      <button onClick={() => setOpen(true)} className="inline-flex items-center gap-2 rounded-xl border border-rose-400/40 bg-rose-400/10 px-4 py-2.5 text-sm font-semibold text-rose-300 transition-colors hover:bg-rose-400/20">
        <Siren className="size-4" /> SOS / Report
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[90] grid place-items-center bg-ink/80 px-4 backdrop-blur-sm"
            onClick={() => setOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.98 }}
              className="w-full max-w-md rounded-2xl border border-line bg-panel p-6 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 font-display text-lg font-semibold">
                  <Siren className="size-5 text-rose-400" /> Raise a report
                </h3>
                <button onClick={() => setOpen(false)} className="rounded-lg p-1.5 text-mist hover:bg-white/5"><X className="size-4" /></button>
              </div>
              <p className="mt-1.5 text-[13px] text-mist">
                Goes straight to the FlightPool ops console with this booking attached. SOS reports are triaged first.
              </p>

              <div className="mt-5 space-y-2">
                {REPORT_TYPES.map((t) => (
                  <label key={t.value} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm transition-colors ${type === t.value ? "border-rose-400/50 bg-rose-400/10" : "border-line bg-panel/60 hover:border-[#2c405f]"}`}>
                    <input type="radio" name="report-type" className="accent-rose-400" checked={type === t.value} onChange={() => setType(t.value)} />
                    {t.label}
                  </label>
                ))}
              </div>

              <textarea
                className="field mt-4 min-h-24 resize-none"
                placeholder="Tell ops what happened…"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                maxLength={1000}
              />

              <button onClick={submit} disabled={busy || message.trim().length < 4} className="mt-5 w-full rounded-xl bg-rose-400 py-3 text-sm font-semibold text-ink transition-opacity hover:opacity-90 disabled:opacity-40">
                {busy ? "Sending…" : "Send to operations"}
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
