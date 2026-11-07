import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { RegisterForm } from "@/components/auth-forms";

export const metadata: Metadata = { title: "Create account" };
export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  const user = await getCurrentUser();
  if (user) {
    redirect(user.role === "driver" ? "/driver" : user.role === "admin" ? "/admin" : "/trips");
  }

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-10 px-5 py-16 sm:px-8 lg:grid-cols-[1fr_1.1fr] lg:items-center">
      <div className="hidden lg:block">
        <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-flare">Join the pool</p>
        <h1 className="mt-4 font-display text-5xl font-semibold leading-[1.02] tracking-tight">
          One account.
          <br />
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-flare to-ember">Zero surge pricing.</span>
        </h1>
        <p className="mt-5 max-w-sm text-sm leading-relaxed text-mist">
          Pick a role — ride as a passenger or drive the airport corridor. Your role is
          assigned server-side at registration and governs everything you can do.
        </p>
        <ul className="mt-8 space-y-3.5 text-sm text-slate-300">
          {[
            "Pool fares drop automatically as riders join",
            "OTP-verified pickup with licensed drivers",
            "Pay in Razorpay Test Mode — full invoice trail",
          ].map((t) => (
            <li key={t} className="flex items-center gap-3">
              <span className="size-1.5 rounded-full bg-mint" /> {t}
            </li>
          ))}
        </ul>
      </div>
      <RegisterForm />
    </div>
  );
}
