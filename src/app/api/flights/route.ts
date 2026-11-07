import type { NextRequest } from "next/server";
import { asc, eq, gte } from "drizzle-orm";
import { db } from "@/db";
import { flights } from "@/db/schema";
import { fail, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * Mock flight verification.
 *   GET /api/flights?number=6e2214   → verify one flight (forgiving format)
 *   GET /api/flights                 → upcoming flights for quick-pick
 */
export async function GET(req: NextRequest) {
  const number = req.nextUrl.searchParams.get("number");

  if (number) {
    const normalized = number.trim().toUpperCase().replace(/\s+/g, "");
    const m = /^([A-Z0-9]{2})-?(\d{1,5})$/.exec(normalized);
    if (!m) return fail(422, "BAD_FLIGHT_NUMBER", "Enter a flight number like 6E-2214.");
    const canonical = `${m[1]}-${m[2]}`;

    const [flight] = await db.select().from(flights).where(eq(flights.flightNumber, canonical)).limit(1);
    if (!flight) {
      return fail(404, "FLIGHT_NOT_FOUND", `We could not verify ${canonical} on today's board. Double-check the number or pick a flight from the list.`);
    }
    return ok({ flight });
  }

  const upcoming = await db
    .select()
    .from(flights)
    .where(gte(flights.arrivesAt, new Date(Date.now() - 6 * 60 * 60_000)))
    .orderBy(asc(flights.departsAt))
    .limit(24);
  return ok({ flights: upcoming });
}
