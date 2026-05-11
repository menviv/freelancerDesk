"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  TransactionInputSchema,
  type TransactionInput,
} from "@/lib/validation/transaction";
import type { OcrResult } from "@/lib/validation/ocr-result";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { allocationNumberRequired } from "@/lib/tax/allocation-number";

export function VerifyClient(props: {
  documentId: string;
  mimeType: string;
  downloadUrl: string;
  extraction: OcrResult | null;
  defaultCurrency: string;
  buyerVatEligible: boolean;
}) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const defaults = useMemo<TransactionInput>(() => {
    const e = props.extraction;
    const subtotal = numberOr(e?.subtotal, 0);
    const vat = numberOr(e?.vat_amount, 0);
    const total = numberOr(e?.total, subtotal + vat);
    return {
      direction: "expense",
      doc_type: e?.doc_type ?? "tax_invoice",
      doc_number: e?.doc_number ?? null,
      doc_date: e?.doc_date ?? new Date().toISOString().slice(0, 10),
      vendor_name: e?.vendor_name ?? null,
      vendor_business_id: e?.vendor_business_id ?? null,
      currency: (e?.currency ?? props.defaultCurrency).toUpperCase(),
      subtotal,
      vat_amount: vat,
      vat_rate: numberOr(e?.vat_rate, 18),
      total,
      fx_rate: null,
      allocation_number: null,
      category: null,
      notes: null,
      buyer_vat_eligible: props.buyerVatEligible,
    };
  }, [props.extraction, props.defaultCurrency, props.buyerVatEligible]);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<TransactionInput>({
    resolver: zodResolver(TransactionInputSchema),
    defaultValues: defaults,
  });

  const currency = watch("currency");
  const docDate = watch("doc_date");
  const subtotal = Number(watch("subtotal"));
  const vatAmount = Number(watch("vat_amount"));
  const fxRate = watch("fx_rate");

  // Auto-fetch FX rate when currency or date changes (non-ILS).
  useEffect(() => {
    let cancelled = false;
    if (currency && currency !== "ILS" && docDate) {
      void fetch(`/api/fx/rate?currency=${currency}&date=${docDate}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { rate?: number } | null) => {
          if (cancelled || !data?.rate) return;
          setValue("fx_rate", data.rate);
        })
        .catch(() => undefined);
    }
    return () => {
      cancelled = true;
    };
  }, [currency, docDate, setValue]);

  const subtotalIls = currency === "ILS" ? subtotal : subtotal * Number(fxRate ?? 0);
  const allocationRequired = allocationNumberRequired({
    docDate: new Date(docDate),
    subtotalIls,
    hasVat: vatAmount > 0,
    buyerVatEligible: props.buyerVatEligible,
  });

  async function onSubmit(values: TransactionInput) {
    setSubmitting(true);
    setServerError(null);
    try {
      const res = await fetch(`/api/documents/${props.documentId}/verify`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(values),
      });
      if (!res.ok) {
        const text = await res.text();
        setServerError(text || `HTTP ${res.status}`);
        return;
      }
      router.push("/documents");
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* LEFT: original document preview */}
      <Card>
        <CardHeader>
          <CardTitle>Original</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <DocumentPreview url={props.downloadUrl} mimeType={props.mimeType} />
          <p className="text-xs text-muted-foreground">
            Signed URL expires in 60 seconds. Refresh the page to renew.
          </p>
        </CardContent>
      </Card>

      {/* RIGHT: editable form */}
      <Card>
        <CardHeader>
          <CardTitle>Extracted fields</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Direction" error={errors.direction?.message}>
                <Select {...register("direction")}>
                  <option value="expense">Expense</option>
                  <option value="income">Income</option>
                </Select>
              </Field>
              <Field label="Document type" error={errors.doc_type?.message}>
                <Select {...register("doc_type")}>
                  <option value="tax_invoice">חשבונית מס (Tax Invoice)</option>
                  <option value="receipt">קבלה (Receipt)</option>
                  <option value="tax_invoice_receipt">
                    חשבונית מס/קבלה (Tax Invoice/Receipt)
                  </option>
                </Select>
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Doc number" error={errors.doc_number?.message}>
                <Input {...register("doc_number")} />
              </Field>
              <Field label="Doc date" error={errors.doc_date?.message}>
                <Input type="date" {...register("doc_date")} />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Vendor name" error={errors.vendor_name?.message}>
                <Input {...register("vendor_name")} />
              </Field>
              <Field label="Vendor BN/ID (ח.פ/ע.מ)" error={errors.vendor_business_id?.message}>
                <Input {...register("vendor_business_id")} placeholder="9 digits" />
              </Field>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <Field label="Currency" error={errors.currency?.message}>
                <Input {...register("currency")} maxLength={3} />
              </Field>
              <Field label="FX rate to ILS" error={errors.fx_rate?.message}>
                <Input
                  type="number"
                  step="0.0001"
                  {...register("fx_rate", { valueAsNumber: true })}
                  disabled={currency === "ILS"}
                />
              </Field>
              <Field label="VAT %" error={errors.vat_rate?.message}>
                <Input
                  type="number"
                  step="0.01"
                  {...register("vat_rate", { valueAsNumber: true })}
                />
              </Field>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <Field label="Subtotal" error={errors.subtotal?.message}>
                <Input
                  type="number"
                  step="0.01"
                  {...register("subtotal", { valueAsNumber: true })}
                />
              </Field>
              <Field label="VAT" error={errors.vat_amount?.message}>
                <Input
                  type="number"
                  step="0.01"
                  {...register("vat_amount", { valueAsNumber: true })}
                />
              </Field>
              <Field label="Total" error={errors.total?.message}>
                <Input
                  type="number"
                  step="0.01"
                  {...register("total", { valueAsNumber: true })}
                />
              </Field>
            </div>

            <Field
              label={
                allocationRequired
                  ? "Allocation Number (מספר הקצאה) — REQUIRED"
                  : "Allocation Number (מספר הקצאה)"
              }
              error={errors.allocation_number?.message}
            >
              <Input
                {...register("allocation_number")}
                placeholder={allocationRequired ? "Required for this invoice under 2026 IL rules" : "Optional"}
                aria-invalid={allocationRequired && !watch("allocation_number")}
              />
            </Field>

            <Field label="Category" error={errors.category?.message}>
              <Input {...register("category")} placeholder="e.g. software_subscription" />
            </Field>

            <Field label="Notes" error={errors.notes?.message}>
              <Input {...register("notes")} />
            </Field>

            {serverError ? (
              <p className="text-sm text-destructive">{serverError}</p>
            ) : null}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => router.back()}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Committing…" : "Commit transaction"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string | undefined;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <Label>{label}</Label>
      {children}
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}

function DocumentPreview({ url, mimeType }: { url: string; mimeType: string }) {
  if (mimeType === "application/pdf") {
    return (
      <object data={url} type="application/pdf" className="h-[600px] w-full rounded border">
        <a href={url} className="text-sm underline">
          Open PDF in new tab
        </a>
      </object>
    );
  }
  // Image preview (jpeg/png/webp/heic — heic may not render in all browsers).
  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={url}
      alt="Original document"
      className="h-auto max-h-[600px] w-full rounded border object-contain"
    />
  );
}

function numberOr(v: number | null | undefined, fallback: number): number {
  return v == null || !Number.isFinite(v) ? fallback : v;
}
