import "server-only";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/server";

/** Server Component / Route Handler guard. Redirects to /login if not signed in. */
export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** Route Handler variant that returns a 401 instead of redirecting. */
type AuthOk = { user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>; response: null };
type AuthFail = { user: null; response: Response };
export async function requireUserOr401(): Promise<AuthOk | AuthFail> {
  const user = await getCurrentUser();
  if (!user) {
    return { user: null, response: new Response("Unauthorized", { status: 401 }) };
  }
  return { user, response: null };
}
