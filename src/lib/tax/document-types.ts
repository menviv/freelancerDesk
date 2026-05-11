import type { IlDocumentType } from "@/types/database";

export const IL_DOCUMENT_TYPES: ReadonlyArray<{
  value: IlDocumentType;
  he: string;
  en: string;
  /** Numeric code used by Israeli accounting software / Form 6111 mappings. */
  code: number;
}> = [
  { value: "tax_invoice", he: "חשבונית מס", en: "Tax Invoice", code: 305 },
  { value: "receipt", he: "קבלה", en: "Receipt", code: 400 },
  { value: "tax_invoice_receipt", he: "חשבונית מס/קבלה", en: "Tax Invoice/Receipt", code: 320 },
];

export function ilDocumentLabel(type: IlDocumentType, lang: "he" | "en" = "he"): string {
  const found = IL_DOCUMENT_TYPES.find((t) => t.value === type);
  return found ? found[lang] : type;
}

export function ilDocumentCode(type: IlDocumentType): number {
  const found = IL_DOCUMENT_TYPES.find((t) => t.value === type);
  return found ? found.code : 0;
}
