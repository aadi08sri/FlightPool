import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { zones } from "@/db/schema";
import { ok } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  const list = await db.select().from(zones).where(eq(zones.active, true)).orderBy(asc(zones.distanceKm));
  return ok({ zones: list });
}
