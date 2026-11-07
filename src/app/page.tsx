import { asc, eq, gte } from "drizzle-orm";
import { db } from "@/db";
import { flights, zones } from "@/db/schema";
import { Landing } from "@/components/landing";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const zoneRows = await db.select().from(zones).where(eq(zones.active, true)).orderBy(asc(zones.distanceKm));
  const flightRows = await db
    .select()
    .from(flights)
    .where(gte(flights.arrivesAt, new Date(Date.now() - 6 * 60 * 60_000)))
    .orderBy(asc(flights.departsAt))
    .limit(12);

  return <Landing zones={zoneRows} flights={flightRows} />;
}
