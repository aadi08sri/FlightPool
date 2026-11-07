import type { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { driverProfiles, users } from "@/db/schema";
import { hashPassword, issueSession, normalizeEmail, toSafeUser } from "@/lib/auth";
import { fail, ok, readJson } from "@/lib/http";
import { clientIp, isSameOrigin, rateLimit } from "@/lib/security";

export const dynamic = "force-dynamic";

const schema = z.object({
  name: z.string().trim().min(2, "Please enter your full name.").max(80),
  email: z.string().trim().email("Please enter a valid email address.").max(255),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(72)
    .regex(/[A-Za-z]/, "Password needs at least one letter.")
    .regex(/[0-9]/, "Password needs at least one digit."),
  phone: z.string().trim().max(24).optional(),
  role: z.enum(["passenger", "driver"]),
  vehicleModel: z.string().trim().max(120).optional(),
  vehiclePlate: z.string().trim().max(20).optional(),
  licenseNumber: z.string().trim().max(40).optional(),
  seatCapacity: z.number().int().min(3).max(8).optional(),
});

/**
 * Passenger/driver registration. Admins are never self-registered — the role
 * is assigned server-side and the admin account comes from the seed script.
 */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return fail(403, "BAD_ORIGIN", "Cross-origin registration is not allowed.");

  const rl = rateLimit(`register:${clientIp(req)}`, 8, 60_000);
  if (!rl.allowed) return fail(429, "RATE_LIMITED", `Too many attempts. Retry in ${rl.retryAfterSec}s.`);

  const body = await readJson(req);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return fail(422, "VALIDATION", first?.message ?? "Please check the form and try again.");
  }

  const input = parsed.data;
  if (input.role === "driver") {
    if (!input.vehicleModel || !input.vehiclePlate || !input.licenseNumber || !input.seatCapacity) {
      return fail(422, "VEHICLE_REQUIRED", "Vehicle model, plate, license and seat capacity are required for drivers.");
    }
  }

  const email = normalizeEmail(input.email);
  const [exists] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (exists) return fail(409, "EMAIL_TAKEN", "An account with this email already exists. Try signing in.");

  const passwordHash = await hashPassword(input.password);

  const user = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(users)
      .values({ name: input.name, email, passwordHash, role: input.role, phone: input.phone || null })
      .returning();

    if (input.role === "driver") {
      await tx.insert(driverProfiles).values({
        userId: created.id,
        vehicleModel: input.vehicleModel!,
        vehiclePlate: input.vehiclePlate!.toUpperCase(),
        licenseNumber: input.licenseNumber!,
        seatCapacity: input.seatCapacity!,
        isOnline: false,
      });
    }
    return created;
  });

  const session = await issueSession(user.id);
  return ok({ user: toSafeUser(user), session }, { status: 201 });
}
