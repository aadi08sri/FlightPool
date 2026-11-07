"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { CarFront, LayoutDashboard, LogOut, ShieldCheck, Ticket, UserRound } from "lucide-react";
import type { SafeUser } from "@/db/schema";
import { api } from "@/lib/client-api";
import { clearSession } from "@/lib/client-session";
import { initials } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Logo } from "@/components/ui";

export function Nav({ user }: { user: SafeUser | null }) {
  const pathname = usePathname();
  if (pathname === "/") return <PublicNav user={user} />;
  return <AppNav user={user} />;
}

function linkCls(active: boolean) {
  return cn(
    "rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors",
    active ? "bg-white/10 text-white" : "text-mist hover:bg-white/5 hover:text-white",
  );
}

function PublicNav({ user }: { user: SafeUser | null }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className={cn("fixed inset-x-0 top-0 z-50 transition-all duration-500", scrolled ? "glass py-2.5" : "bg-transparent py-4")}>
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 sm:px-8">
        <Link href="/" aria-label="FlightPool home">
          <Logo />
        </Link>
        <nav className="hidden items-center gap-1 md:flex">
          <a href="#how" className={linkCls(false)}>How it works</a>
          <a href="#zones" className={linkCls(false)}>Zones & fares</a>
          <a href="#savings" className={linkCls(false)}>Pool savings</a>
          <a href="#safety" className={linkCls(false)}>Safety</a>
        </nav>
        <div className="flex items-center gap-2.5">
          {user ? (
            <>
              <span className="hidden text-xs text-mist sm:block">Signed in as {user.name.split(" ")[0]}</span>
              <Link href="/trips" className="btn-primary !px-4 !py-2 text-[13px]">Open app</Link>
            </>
          ) : (
            <>
              <Link href="/login" className="btn-ghost !px-4 !py-2 text-[13px]">Sign in</Link>
              <Link href="/register" className="btn-primary !px-4 !py-2 text-[13px]">Create account</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

function AppNav({ user }: { user: SafeUser | null }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const signOut = async () => {
    await api("/api/auth/logout", { method: "POST", body: {} });
    clearSession();
    router.push("/");
    router.refresh();
  };

  return (
    <header className="sticky top-0 z-50 glass border-x-0 border-t-0">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5 sm:px-8">
        <Link href="/" aria-label="FlightPool home">
          <Logo />
        </Link>

        {user && (
          <nav className="hidden items-center gap-1 md:flex">
            <Link href="/book" className={linkCls(pathname.startsWith("/book"))}>
              <span className="inline-flex items-center gap-1.5"><Ticket className="size-3.5" /> Book a ride</span>
            </Link>
            {user.role === "passenger" && (
              <Link href="/trips" className={linkCls(pathname.startsWith("/trips"))}>
                <span className="inline-flex items-center gap-1.5"><UserRound className="size-3.5" /> My trips</span>
              </Link>
            )}
            {user.role === "driver" && (
              <Link href="/driver" className={linkCls(pathname.startsWith("/driver"))}>
                <span className="inline-flex items-center gap-1.5"><CarFront className="size-3.5" /> Driver console</span>
              </Link>
            )}
            {user.role === "admin" && (
              <Link href="/admin" className={linkCls(pathname.startsWith("/admin"))}>
                <span className="inline-flex items-center gap-1.5"><ShieldCheck className="size-3.5" /> Admin</span>
              </Link>
            )}
          </nav>
        )}

        <div className="flex items-center gap-2.5">
          {!user ? (
            <>
              <Link href="/login" className="btn-ghost !px-4 !py-2 text-[13px]">Sign in</Link>
              <Link href="/register" className="btn-primary !px-4 !py-2 text-[13px]">Create account</Link>
            </>
          ) : (
            <div className="relative" ref={menuRef}>
              <button
                onClick={() => setOpen((o) => !o)}
                className="flex items-center gap-2.5 rounded-xl border border-line bg-panel/80 py-1.5 pl-1.5 pr-3 transition-colors hover:border-[#2c405f]"
              >
                <span className="grid size-8 place-items-center rounded-lg bg-gradient-to-br from-flare/25 to-ember/20 font-display text-xs font-semibold text-flare">
                  {initials(user.name)}
                </span>
                <span className="hidden text-left sm:block">
                  <span className="block text-[13px] font-medium leading-tight">{user.name}</span>
                  <span className="block text-[10px] uppercase tracking-[0.14em] text-mist">{user.role}</span>
                </span>
              </button>
              <AnimatePresence>
                {open && (
                  <motion.div
                    initial={{ opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.98 }}
                    transition={{ duration: 0.16 }}
                    className="glass absolute right-0 top-12 w-56 rounded-xl p-1.5 shadow-2xl"
                  >
                    <div className="border-b border-line px-3 py-2.5">
                      <p className="truncate text-[13px] font-medium">{user.email}</p>
                      <p className="mt-0.5 text-[11px] text-mist">
                        {user.role === "driver" ? "Driver account" : user.role === "admin" ? "Operations admin" : "Passenger account"}
                      </p>
                    </div>
                    {user.role === "admin" && (
                      <Link href="/admin" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-[13px] text-slate-200 hover:bg-white/5">
                        <LayoutDashboard className="size-4 text-mist" /> Admin console
                      </Link>
                    )}
                    <button onClick={signOut} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[13px] text-rose-300 hover:bg-rose-400/10">
                      <LogOut className="size-4" /> Sign out
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
