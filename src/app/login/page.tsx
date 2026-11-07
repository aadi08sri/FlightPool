import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "@/components/auth-forms";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) {
    redirect(user.role === "driver" ? "/driver" : user.role === "admin" ? "/admin" : "/trips");
  }

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-10 px-5 py-16 sm:px-8 lg:grid-cols-[1fr_1.1fr] lg:items-center">
      <div className="hidden lg:block">
        <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-flare">Welcome back</p>
        <h1 className="mt-4 font-display text-5xl font-semibold leading-[1.02] tracking-tight">
          Your ride is already
          <br />
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-flare to-ember">being pooled.</span>
        </h1>
        <p className="mt-5 max-w-sm text-sm leading-relaxed text-mist">
          Sign in to see your pools, pickup OTPs, pooled savings and driver details — one
          account for passengers, drivers and ops.
        </p>
        <div className="card mt-10 max-w-sm p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-mist">Demo accounts</p>
          <div className="mt-3 space-y-1.5 font-mono text-xs text-slate-300">
            <p>aisha@flightpool.app <span className="text-mist">· passenger</span></p>
            <p>ravi@flightpool.app <span className="text-mist">· driver</span></p>
            <p>admin@flightpool.app <span className="text-mist">· admin</span></p>
            <p className="pt-1.5 text-mist">password for all: <span className="text-flare">FlightPool@123</span></p>
          </div>
        </div>
      </div>
      <LoginForm />
    </div>
  );
}
