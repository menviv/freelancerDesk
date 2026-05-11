import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUserOr401 } from "@/lib/auth/guards";
import { rateLimit } from "@/lib/security/rate-limit";
import { getRateToIls } from "@/lib/fx/boi";

const QuerySchema = z.object({
  currency: z.string().regex(/^[A-Za-z]{3}$/),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

/** GET /api/fx/rate?currency=USD&date=2026-05-08 */
export async function GET(request: Request) {
  const { user, response } = await requireUserOr401();
  if (!user) return response;

  const limit = await rateLimit(`fx:${user.id}`, { limit: 60, windowMs: 60_000 });
  if (!limit.ok) return new Response("Too Many Requests", { status: 429 });

  const url = new URL(request.url);
  const parsed = QuerySchema.safeParse({
    currency: url.searchParams.get("currency"),
    date: url.searchParams.get("date"),
  });
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  try {
    const lookup = await getRateToIls(parsed.data.currency, parsed.data.date);
    return NextResponse.json(lookup);
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "fx_failed" },
      { status: 502 },
    );
  }
}
