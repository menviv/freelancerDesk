import { NextResponse } from "next/server";
import { requireUserOr401 } from "@/lib/auth/guards";
import { createServerSupabase } from "@/lib/supabase/server";
import { TransactionInputSchema } from "@/lib/validation/transaction";
import { audit, requestMeta } from "@/lib/security/audit";

/**
 * POST /api/documents/[id]/verify
 *
 * The user has reviewed the OCR extraction and is committing it as a
 * verified transaction. The server re-validates against the same Zod
 * schema the form used (defense in depth) and writes via the user's
 * RLS-bound client — no service role on this path.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { user, response } = await requireUserOr401();
  if (!user) return response;

  const { id: documentId } = await context.params;
  const supabase = await createServerSupabase();

  const body = (await request.json().catch(() => null)) as unknown;
  const parsed = TransactionInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  // Owner check on the document. RLS would already block, but a 404 is
  // friendlier than a Postgres permission error in the UI.
  const { data: doc } = await supabase
    .from("documents")
    .select("id, status")
    .eq("id", documentId)
    .maybeSingle();
  if (!doc) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const tx = parsed.data;
  const insert = await supabase
    .from("transactions")
    .insert({
      user_id: user.id,
      document_id: documentId,
      direction: tx.direction,
      doc_type: tx.doc_type,
      doc_number: tx.doc_number ?? null,
      doc_date: tx.doc_date,
      vendor_name: tx.vendor_name ?? null,
      vendor_business_id: tx.vendor_business_id ?? null,
      currency: tx.currency,
      subtotal: tx.subtotal,
      vat_amount: tx.vat_amount,
      vat_rate: tx.vat_rate,
      total: tx.total,
      fx_rate: tx.fx_rate ?? null,
      allocation_number: tx.allocation_number ?? null,
      category: tx.category ?? null,
      notes: tx.notes ?? null,
    })
    .select("id")
    .single();

  if (insert.error) {
    return NextResponse.json({ error: insert.error.message }, { status: 400 });
  }

  await supabase.from("documents").update({ status: "verified" }).eq("id", documentId);

  await audit({
    user_id: user.id,
    action: "document.verify",
    entity: "transaction",
    entity_id: insert.data.id,
    ...requestMeta(request),
  });

  return NextResponse.json({ ok: true, transaction_id: insert.data.id });
}
