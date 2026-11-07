"use client";

import Image from "next/image";
import Link from "next/link";
import { motion, type Variants } from "framer-motion";
import {
  ArrowRight,
  CarFront,
  CircleDollarSign,
  KeyRound,
  Landmark,
  Lock,
  MapPin,
  Plane,
  Radar,
  ShieldCheck,
  Siren,
  Sparkles,
  Timer,
  UsersRound,
  Zap,
} from "lucide-react";
import type { Flight, Zone } from "@/db/schema";
import { discountBpsForMembers, quoteForZone } from "@/lib/pricing";
import { fmtTime, inr } from "@/lib/format";
import { SectionHeading } from "@/components/ui";

const EASE = [0.22, 1, 0.36, 1] as const;

const rise: Variants = {
  hidden: { opacity: 0, y: 28 },
  show: { opacity: 1, y: 0, transition: { duration: 0.7, ease: EASE } },
};

const stagger: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.1, delayChildren: 0.15 } },
};

function flightChip(f: Flight) {
  const route =
    f.direction === "arrival" ? `${f.remoteCode} → BLR` : `BLR → ${f.remoteCode}`;
  const t = f.direction === "arrival" ? f.arrivesAt : f.departsAt;
  return `${f.flightNumber}  ·  ${route}  ·  ${fmtTime(t)}  ·  ${f.status.replace("_", " ").toUpperCase()}`;
}

export function Landing({ zones, flights }: { zones: Zone[]; flights: Flight[] }) {
  const exampleZone = zones[2] ?? zones[0];
  const tickerFlights = flights.length > 0 ? flights : [];

  return (
    <div className="overflow-x-clip">
      {/* ── Hero ─────────────────────────────────────────────────────────── */}
      <section className="relative flex min-h-[100svh] flex-col">
        <div className="absolute inset-0 noise hero-mask">
          <Image
            src="/images/hero-aerial.jpg"
            alt="Aerial night view of an airport with glowing runways"
            fill
            priority
            className="object-cover"
          />
        </div>

        <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-5 pb-40 pt-36 sm:px-8">
          <motion.div variants={stagger} initial="hidden" animate="show" className="max-w-3xl">
            <motion.p
              variants={rise}
              className="inline-flex items-center gap-2 rounded-full border border-flare/30 bg-flare/10 px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-flare"
            >
              <Radar className="size-3.5" /> Now pooling at Kempegowda Intl · BLR
            </motion.p>

            <motion.h1
              variants={rise}
              className="mt-6 font-display text-[clamp(2.6rem,7vw,5.2rem)] font-semibold leading-[0.98] tracking-[-0.03em]"
            >
              Your flight landed.
              <br />
              So did a ride
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-flare to-ember"> going your way.</span>
            </motion.h1>

            <motion.p variants={rise} className="mt-6 max-w-xl text-base leading-relaxed text-slate-300/90 sm:text-lg">
              FlightPool matches riders on the same flight heading to the same zone into one
              verified car. OTP-checked pickup, transparent zone fares, and up to 40% off when the pool fills.
            </motion.p>

            <motion.div variants={rise} className="mt-9 flex flex-wrap items-center gap-3.5">
              <Link href="/register" className="btn-primary text-base !px-7 !py-3.5">
                Pool my next ride <ArrowRight className="size-4" />
              </Link>
              <a href="#how" className="btn-ghost text-base !px-7 !py-3.5">How pooling works</a>
            </motion.div>

            <motion.div variants={rise} className="mt-12 flex flex-wrap gap-3">
              {[
                { icon: UsersRound, text: "3,100+ rides pooled" },
                { icon: CircleDollarSign, text: "Avg ₹244 saved / ride" },
                { icon: Timer, text: "~4 min to match" },
                { icon: ShieldCheck, text: "OTP-verified pickups" },
              ].map(({ icon: Icon, text }) => (
                <span key={text} className="glass inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-xs text-slate-200">
                  <Icon className="size-3.5 text-flare" /> {text}
                </span>
              ))}
            </motion.div>
          </motion.div>
        </div>

        {/* Live flight ticker */}
        <div className="absolute inset-x-0 bottom-0 z-10 border-t border-white/10 bg-ink/70 backdrop-blur-md">
          <div className="flex items-stretch">
            <div className="hidden shrink-0 items-center gap-2 border-r border-white/10 px-5 sm:flex">
              <span className="size-2 rounded-full bg-mint animate-pulse-dot" />
              <span className="text-[10px] font-semibold uppercase tracking-[0.24em] text-mist">Live board</span>
            </div>
            <div className="relative flex-1 overflow-hidden py-3 [mask-image:linear-gradient(90deg,transparent,black_6%,black_94%,transparent)]">
              <div className="flex w-max animate-marquee gap-10 whitespace-nowrap pl-6">
                {[...tickerFlights, ...tickerFlights].map((f, i) => (
                  <span key={`${f.id}-${i}`} className="font-mono text-xs tracking-wider text-slate-300/80">
                    {flightChip(f)}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── How it works ─────────────────────────────────────────────────── */}
      <section id="how" className="relative py-28">
        <SectionHeading
          eyebrow="How it works"
          title="From touchdown to doorstep, minus the solo fare"
          copy="Four deterministic steps. No surge roulette, no waiting at the curb hoping the surge drops."
        />
        <div className="mx-auto mt-16 grid w-full max-w-6xl gap-5 px-5 sm:grid-cols-2 sm:px-8 lg:grid-cols-4">
          {[
            { icon: Plane, step: "01", title: "Verify your flight", copy: "Enter your flight number — we match it against the live board and pin your arrival window automatically." },
            { icon: MapPin, step: "02", title: "Pick your zone", copy: "The city is split into flat-fare zones. You see the exact price per seat before you commit." },
            { icon: UsersRound, step: "03", title: "We pool you", copy: "Riders on your flight going to your zone land in the same pool. Same flight + same zone = one car." },
            { icon: KeyRound, step: "04", title: "OTP-verified pickup", copy: "Your driver arrives in the pickup window. A 6-digit OTP starts the ride — no mix-ups, ever." },
          ].map(({ icon: Icon, step, title, copy }, i) => (
            <motion.div
              key={step}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-80px" }}
              transition={{ duration: 0.6, delay: i * 0.09, ease: EASE }}
              className="card card-hover relative p-6"
            >
              <div className="flex items-center justify-between">
                <span className="grid size-11 place-items-center rounded-xl border border-flare/25 bg-flare/10 text-flare">
                  <Icon className="size-5" />
                </span>
                <span className="font-mono text-xs text-mist/70">{step}</span>
              </div>
              <h3 className="mt-5 font-display text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-[13px] leading-relaxed text-mist">{copy}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* ── Zone fare board ──────────────────────────────────────────────── */}
      <section id="zones" className="relative border-y border-line bg-[#070d18]/80 py-28">
        <SectionHeading
          eyebrow="Zones & fares"
          title="A departures board, but for cabs"
          copy="Flat zone pricing per seat. The fare you see on this board is the fare on your receipt."
        />
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.7, ease: EASE }}
          className="mx-auto mt-14 w-full max-w-5xl px-5 sm:px-8"
        >
          <div className="card overflow-hidden !rounded-2xl">
            <div className="flex items-center justify-between border-b border-line bg-panel/60 px-6 py-4">
              <span className="font-mono text-xs uppercase tracking-[0.3em] text-mist">BLR · City zones</span>
              <span className="inline-flex items-center gap-2 text-[11px] text-mint">
                <span className="size-1.5 rounded-full bg-mint animate-pulse-dot" /> Fares live
              </span>
            </div>
            <div className="divide-y divide-line">
              {zones.map((z, i) => {
                const q = quoteForZone(z, 1);
                return (
                  <motion.div
                    key={z.id}
                    initial={{ opacity: 0, x: -14 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.45, delay: i * 0.05, ease: EASE }}
                    className="group grid grid-cols-[1fr_auto] items-center gap-4 px-6 py-4 transition-colors hover:bg-white/[0.03] sm:grid-cols-[1fr_auto_auto_auto]"
                  >
                    <div>
                      <p className="font-display text-base font-semibold">{z.name}</p>
                      <p className="font-mono text-[11px] uppercase tracking-widest text-mist">{z.code} · {z.distanceKm} km from BLR</p>
                    </div>
                    <p className="hidden font-mono text-xs text-mist sm:block">
                      {inr(z.baseFareInr)} base + {inr(z.perKmInr)}/km
                    </p>
                    <p className="font-display text-lg font-semibold tabular text-flare sm:text-right">{inr(q.perSeatInr)}<span className="text-xs font-normal text-mist"> /seat</span></p>
                    <Link href={`/book?zone=${z.id}`} className="hidden items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-slate-300 opacity-0 transition-all group-hover:opacity-100 hover:border-flare/40 hover:text-flare sm:inline-flex">
                      Book <ArrowRight className="size-3" />
                    </Link>
                  </motion.div>
                );
              })}
            </div>
          </div>
          <p className="mt-3 text-center text-xs text-mist">Pool discounts apply on top — fares drop as riders join your pool.</p>
        </motion.div>
      </section>

      {/* ── Pool savings ─────────────────────────────────────────────────── */}
      <section id="savings" className="relative py-28">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-14 px-5 sm:px-8 lg:grid-cols-2">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-100px" }}
            transition={{ duration: 0.7, ease: EASE }}
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-flare">Pool economics</p>
            <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              Every seat that joins drops everyone&rsquo;s fare
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-mist">
              A pool is capped at four seats, so matching stays fast. Here is a sample fare to{" "}
              {exampleZone?.name ?? "the city"} as the pool fills — the discount is applied
              automatically and re-priced for every rider in the pool.
            </p>

            <div className="mt-8 space-y-3.5">
              {[1, 2, 3, 4].map((n, i) => {
                if (!exampleZone) return null;
                const q = quoteForZone(exampleZone, 1);
                const bps = discountBpsForMembers(n);
                const fare = Math.round((q.perSeatInr * (10000 - bps)) / 10000);
                const width = 100 - [0, 25, 33, 40][i]! * 0.75;
                return (
                  <div key={n} className="flex items-center gap-4">
                    <span className="w-20 font-mono text-[11px] uppercase tracking-widest text-mist">
                      {n} rider{n > 1 ? "s" : ""}
                    </span>
                    <div className="h-9 flex-1 overflow-hidden rounded-lg border border-line bg-panel/60">
                      <motion.div
                        initial={{ width: "100%" }}
                        whileInView={{ width: `${width}%` }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.9, delay: 0.2 + i * 0.12, ease: EASE }}
                        className="flex h-full items-center rounded-r-md bg-gradient-to-r from-ember/70 to-flare px-3"
                      >
                        <span className="font-display text-sm font-semibold text-ink tabular">{inr(fare)}</span>
                      </motion.div>
                    </div>
                    <span className="w-14 text-right font-mono text-xs text-mint tabular">
                      {bps > 0 ? `−${bps / 100}%` : "—"}
                    </span>
                  </div>
                );
              })}
            </div>
            <p className="mt-4 text-xs text-mist">Sample: one seat, {exampleZone?.name}, {exampleZone?.distanceKm} km. Discount curve 0% → 25% → 33% → 40%.</p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true, margin: "-100px" }}
            transition={{ duration: 0.8, ease: EASE }}
            className="relative"
          >
            <div className="relative overflow-hidden rounded-2xl border border-line">
              <Image src="/images/pool-tarmac.jpg" alt="Pooled car waiting at the airport pickup lane at dusk" width={880} height={660} className="h-full w-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-ink/90 via-ink/20 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-6">
                <div className="glass inline-flex items-center gap-3 rounded-xl px-4 py-3">
                  <CarFront className="size-5 text-flare" />
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-widest text-mist">Pool PL-6E2214-INDI</p>
                    <p className="text-sm font-medium">4 riders · Indiranagar · pickup 21:35–21:50</p>
                  </div>
                </div>
              </div>
            </div>
            <div className="absolute -right-4 -top-4 hidden animate-floaty sm:block">
              <div className="glass rounded-xl px-4 py-3 text-center shadow-2xl">
                <p className="font-display text-2xl font-semibold text-flare tabular">40%</p>
                <p className="text-[10px] uppercase tracking-widest text-mist">max pool discount</p>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── Safety / trust grid ──────────────────────────────────────────── */}
      <section id="safety" className="relative border-t border-line py-28">
        <SectionHeading
          eyebrow="Safety & operations"
          title="Engineered like an ops console, not a hackathon toy"
          copy="The funnels you never see are the ones that matter: auth hardening, audit trails, and a real admin surface."
        />
        <div className="mx-auto mt-16 grid w-full max-w-6xl gap-5 px-5 sm:grid-cols-2 sm:px-8 lg:grid-cols-3">
          {[
            { icon: KeyRound, title: "OTP pickup handshake", copy: "Rides start only when the driver enters the rider's 6-digit OTP. Wrong-car pickups become impossible." },
            { icon: ShieldCheck, title: "Vetted, verified drivers", copy: "License, plate and vehicle validated at onboarding. Ratings tracked per completed pool." },
            { icon: Siren, title: "SOS straight to ops", copy: "One-tap SOS from any live trip lands on the admin console with the booking context attached." },
            { icon: Lock, title: "Hardened auth", copy: "bcrypt-hashed passwords, short-lived HttpOnly JWT sessions, double-submit CSRF on mutations." },
            { icon: Zap, title: "Rate-limited endpoints", copy: "Login and registration are IP rate-limited with generic error envelopes — no account oracles." },
            { icon: Landmark, title: "Auditable test payments", copy: "Razorpay Test Mode-style captures with idempotent order refs and a full payment ledger." },
          ].map(({ icon: Icon, title, copy }, i) => (
            <motion.div
              key={title}
              initial={{ opacity: 0, y: 22 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.55, delay: (i % 3) * 0.08, ease: EASE }}
              className="card card-hover p-6"
            >
              <span className="grid size-10 place-items-center rounded-lg border border-line bg-panel text-ice">
                <Icon className="size-4.5" />
              </span>
              <h3 className="mt-4 font-display text-base font-semibold">{title}</h3>
              <p className="mt-2 text-[13px] leading-relaxed text-mist">{copy}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* ── CTA ──────────────────────────────────────────────────────────── */}
      <section className="relative px-5 pb-28 sm:px-8">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.7, ease: EASE }}
          className="relative mx-auto max-w-5xl overflow-hidden rounded-3xl border border-flare/25 bg-gradient-to-br from-flare/15 via-panel to-panel px-8 py-16 text-center"
        >
          <div className="absolute -left-16 -top-16 size-56 rounded-full bg-flare/20 blur-3xl" />
          <div className="absolute -bottom-20 -right-10 size-64 rounded-full bg-ember/15 blur-3xl" />
          <Sparkles className="mx-auto size-7 text-flare" />
          <h2 className="mx-auto mt-4 max-w-xl font-display text-3xl font-semibold tracking-tight sm:text-4xl">
            The next seat on your flight could pay for your coffee
          </h2>
          <p className="mx-auto mt-3 max-w-md text-sm text-mist">
            Create a passenger account, verify your flight, and let the matcher do the rest.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
            <Link href="/register" className="btn-primary !px-7 !py-3.5">Create free account <ArrowRight className="size-4" /></Link>
            <Link href="/login" className="btn-ghost !px-7 !py-3.5">I already have one</Link>
          </div>
        </motion.div>
      </section>

      {/* ── Footer ───────────────────────────────────────────────────────── */}
      <footer className="border-t border-line bg-[#04070d]">
        <div className="mx-auto grid w-full max-w-6xl gap-10 px-5 py-14 sm:grid-cols-4 sm:px-8">
          <div className="sm:col-span-2">
            <span className="font-display text-lg font-semibold">Flight<span className="text-flare">Pool</span></span>
            <p className="mt-3 max-w-sm text-[13px] leading-relaxed text-mist">
              Deterministic airport ride pooling — same flight, same zone, one verified car.
              Built as a fullstack reference project with Next.js, PostgreSQL and Drizzle ORM.
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-mist">Product</p>
            <ul className="mt-3 space-y-2 text-[13px] text-slate-300">
              <li><a href="#how" className="hover:text-flare">How pooling works</a></li>
              <li><a href="#zones" className="hover:text-flare">Zones & fares</a></li>
              <li><a href="#savings" className="hover:text-flare">Pool savings</a></li>
              <li><a href="#safety" className="hover:text-flare">Safety</a></li>
            </ul>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-mist">Accounts</p>
            <ul className="mt-3 space-y-2 text-[13px] text-slate-300">
              <li><Link href="/register" className="hover:text-flare">Passenger signup</Link></li>
              <li><Link href="/register" className="hover:text-flare">Drive with us</Link></li>
              <li><Link href="/login" className="hover:text-flare">Sign in</Link></li>
              <li><Link href="/login" className="hover:text-flare">Admin console</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-line">
          <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-5 sm:px-8">
            <p className="font-mono text-[11px] text-mist">© 2026 FlightPool · BLR pilot zone</p>
            <p className="font-mono text-[11px] text-mist">Next.js 16 · PostgreSQL · Drizzle ORM · Razorpay Test Mode</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
