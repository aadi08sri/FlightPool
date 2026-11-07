"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { BadgeCheck, CreditCard, Landmark, ShieldCheck, X } from "lucide-react";
import { api } from "@/lib/client-api";
import { inr } from "@/lib/format";
import { useToast } from "@/components/toast";
import { Spinner } from "@/components/ui";

/**
 * Razorpay Test Mode-style checkout modal. The server capture is idempotent,
 * so double-clicks never double-charge.
 */
export function PayButton({
  bookingId,
  amountInr,
  reference,
  label = "Pay now",
  className = "btn-primary",
  onPaid,
}: {
  bookingId: string;
  amountInr: number;
  reference: string;
  label?: string;
  className?: string;
  onPaid?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const toast = useToast();
  const router = useRouter();

  const pay = async () => {
    if (busy) return;
    setBusy(true);
    const res = await api("/api/bookings/" + bookingId + "/payment", { method: "POST", body: {} });
    setBusy(false);
    if (res.error) {
      toast.push(res.error.message, "err");
      return;
    }
    setDone(true);
    toast.push("Payment captured · order ref stored", "ok");
    setTimeout(() => {
      setOpen(false);
      onPaid?.();
      router.refresh();
    }, 1400);
  };

  return (
    <>
      <button className={className} onClick={() => setOpen(true)}>
        <CreditCard className="size-4" /> {label}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[90] grid place-items-center bg-ink/80 px-4 backdrop-blur-sm"
            onClick={() => !busy && setOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 320, damping: 30 }}
              className="w-full max-w-md overflow-hidden rounded-2xl border border-line bg-panel shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-line bg-[#0d1524] px-5 py-4">
                <div className="flex items-center gap-2.5">
                  <Landmark className="size-4 text-ice" />
                  <div>
                    <p className="text-sm font-semibold">Razorpay Secure</p>
                    <p className="font-mono text-[10px] uppercase tracking-widest text-flare">Test Mode · no real charge</p>
                  </div>
                </div>
                <button onClick={() => !busy && setOpen(false)} className="rounded-lg p-1.5 text-mist hover:bg-white/5 hover:text-white">
                  <X className="size-4" />
                </button>
              </div>

              {done ? (
                <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
                  <motion.span initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 300, damping: 18 }}>
                    <BadgeCheck className="size-12 text-mint" />
                  </motion.span>
                  <p className="font-display text-lg font-semibold">Payment captured</p>
                  <p className="text-sm text-mist">Receipt added to your trip ledger. Safe travels!</p>
                </div>
              ) : (
                <div className="px-5 py-5">
                  <div className="flex items-center justify-between rounded-xl border border-line bg-ink/40 px-4 py-3">
                    <div>
                      <p className="text-xs text-mist">FlightPool · Ride fare</p>
                      <p className="font-mono text-[11px] text-mist">{reference}</p>
                    </div>
                    <p className="font-display text-xl font-semibold tabular">{inr(amountInr)}</p>
                  </div>

                  <div className="mt-4 space-y-3">
                    <label className="block text-[11px] font-medium uppercase tracking-[0.16em] text-mist">
                      Card number
                      <input className="field mt-1.5 font-mono" defaultValue="4111 1111 1111 1111" readOnly />
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="block text-[11px] font-medium uppercase tracking-[0.16em] text-mist">
                        Expiry
                        <input className="field mt-1.5 font-mono" defaultValue="12 / 29" readOnly />
                      </label>
                      <label className="block text-[11px] font-medium uppercase tracking-[0.16em] text-mist">
                        CVV
                        <input className="field mt-1.5 font-mono" type="password" defaultValue="123" readOnly />
                      </label>
                    </div>
                  </div>

                  <button onClick={pay} disabled={busy} className="btn-primary mt-5 w-full !py-3">
                    {busy ? <Spinner /> : <ShieldCheck className="size-4" />}
                    {busy ? "Contacting bank…" : `Pay ${inr(amountInr)}`}
                  </button>
                  <p className="mt-3 text-center font-mono text-[10px] text-mist">
                    Test card pre-filled · capture is simulated server-side
                  </p>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
