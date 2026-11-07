import { getCurrentUser } from "@/lib/auth";
import { ok } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Session restore for client components. */
export async function GET() {
  const user = await getCurrentUser();
  return ok({ user });
}
