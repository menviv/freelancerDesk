import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUserOr401 } from "@/lib/auth/guards";
import { rateLimit } from "@/lib/security/rate-limit";
import { audit, requestMeta } from "@/lib/security/audit";
import { createServerSupabase } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { buildAccountantZip } from "@/lib/exports/zip";
import type { Database } from "@/types/database";

type DocRow = Database["public"]["Tables"]["documents"]["Row"];

const QuerySchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

/** GET /api/exports/accountant-package?from=2026-01-01&to=2026-03-31 */
export async function GET(request: Request) {
  const { user, response } = await requireUserOr401();
  if (!user) return response;

  const limit = await rateLimit(`export:${user.id}`, { limit: 5, windowMs: 60_000 });
  if (!limit.ok) {
    return new Response("Too Many Requests", {
      status: 429,
      headers: { "Retry-After": String(limit.retryAfterSeconds) },
    });
  }

  const url = new URL(request.url);
  const parsed = QuerySchema.safeParse({
    from: url.searchParams.get("from"),
    to: url.searchParams.get("to"),
  });
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  // RLS-bound client — no service role for read access here.
  const supabase = await createServerSupabase();
  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("user_id", user.id)
    .single();

  const { data: txns, error: txErr } = await supabase
    .from("transactions")
    .select("*")
    .gte("doc_date", parsed.data.from)
    .lte("doc_date", parsed.data.to)
    .order("doc_date", { ascending: true });
  if (txErr) return NextResponse.json({ error: txErr.message }, { status: 500 });

  const docIds = (txns ?? [])
    .map((t) => t.document_id)
    .filter((d): d is string => Boolean(d));
  const docsById = new Map<string, DocRow | null>();
  if (docIds.length > 0) {
    const { data: docs } = await supabase
      .from("documents")
      .select("*")
      .in("id", docIds);
    for (const d of docs ?? []) docsById.set(d.id, d);
  }

  const documentsByTxId = new Map<string, DocRow | null>();
  for (const t of txns ?? []) {
    documentsByTxId.set(t.id, t.document_id ? docsById.get(t.document_id) ?? null : null);
  }

  // We pull bytes via the admin client INSIDE buildAccountantZip — but
  // ownership has already been proven by the RLS-bound select above.
  void adminSupabase; // type-side hint that admin is used downstream

  const incomeIls = sumByDirection(txns, "income");
  const expenseIls = sumByDirection(txns, "expense");
  const vatCollected = sumVatByDirection(txns, "income");
  const vatDeductible = sumVatByDirection(txns, "expense");
  const profitProvision =
    (Number(profile?.income_tax_rate_pct ?? 31) + Number(profile?.bituach_leumi_pct ?? 17.83)) /
    100;
  const grossProfit = incomeIls - expenseIls;
  const netForecast = grossProfit > 0 ? grossProfit * (1 - profitProvision) : grossProfit;

  const zip = await buildAccountantZip({
    profile: profile!,
    transactions: txns ?? [],
    documentsByTxId,
    summary: {
      periodStart: parsed.data.from,
      periodEnd: parsed.data.to,
      totalIncomeIls: incomeIls,
      totalExpenseIls: expenseIls,
      vatCollectedIls: vatCollected,
      vatDeductibleIls: vatDeductible,
      vatDueIls: vatCollected - vatDeductible,
      netProfitForecastIls: netForecast,
      generatedAt: new Date().toISOString(),
    },
  });

  await audit({
    user_id: user.id,
    action: "export.accountant_package",
    ...requestMeta(request),
    metadata: { from: parsed.data.from, to: parsed.data.to, txn_count: txns?.length ?? 0 },
  });

  const filename = `freelancedesk_${parsed.data.from}_${parsed.data.to}.zip`;
  // Copy into a fresh ArrayBuffer-backed Uint8Array so DOM types accept it
  // (Node 22's Buffer types use ArrayBufferLike which can be SharedArrayBuffer).
  const ab = new ArrayBuffer(zip.byteLength);
  new Uint8Array(ab).set(zip);
  const blob = new Blob([ab], { type: "application/zip" });
  return new Response(blob, {
    status: 200,
    headers: {
      "content-type": "application/zip",
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "private, no-store",
    },
  });
}

type Tx = Database["public"]["Tables"]["transactions"]["Row"];

function sumByDirection(txns: Tx[] | null, dir: "income" | "expense"): number {
  return (txns ?? [])
    .filter((t) => t.direction === dir)
    .reduce((acc, t) => acc + Number(t.total_ils), 0);
}

function sumVatByDirection(txns: Tx[] | null, dir: "income" | "expense"): number {
  return (txns ?? [])
    .filter((t) => t.direction === dir)
    .reduce((acc, t) => acc + Number(t.vat_amount) * Number(t.fx_rate ?? 1), 0);
}
