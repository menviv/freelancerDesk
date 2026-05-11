/**
 * Public env, safe to import from any module (client or server).
 *
 * Server-only env vars live in [`./env.ts`](./env.ts) which is gated with
 * `import "server-only"` and bundles will refuse to compile if reached
 * from a Client Component.
 */
export const publicEnv = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
};
