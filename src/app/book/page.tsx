import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { asc, eq, gte } from "drizzle-orm";
import { db } from "@/db";
import { flights, zones } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { PageShell } from "@/components/ui";
import { BookWizard } from "@/components/book-wizard";

export const metadata: Metadata = { title: "Book a ride" };
export const dynamic = "force-dynamic";

export default async function BookPage({ searchParams }: { searchParams: Promise<{ zone?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role === "driver") redirect("/driver");
  if (user.role === "admin") redirect("/admin");

  const { zone } = await searchParams;
  const zoneRows = await db.select().from(zones).where(eq(zones.active, true)).orderBy(asc(zones.distanceKm));
  const flightRows = await db
    .select()
    .from(flights)
    .where(gte(flights.arrivesAt, new Date(Date.now() - 2 * 60 * 60_000)))
    .orderBy(asc(flights.departsAt))
    .limit(8);

  return (
    <PageShell>
      <div className="mx-auto mb-10 max-w-3xl text-center">
        <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-flare">Book a pooled ride</p>
        <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
          Flight in, zone out — we handle the middle
        </h1>
      </div>
      <BookWizard zones={zoneRows} flights={flightRows} initialZoneId={zone} />
    </PageShell>
  );
}
