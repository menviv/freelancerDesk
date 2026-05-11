/**
 * Hand-maintained type stub for the Supabase Database schema. In a real
 * deployment, regenerate via:
 *
 *     npx supabase gen types typescript --local > src/types/database.ts
 *
 * Keeping a hand-written stub here lets the rest of the codebase compile
 * before the local Supabase stack is up.
 *
 * Each table includes `Relationships: []` because @supabase/postgrest-js
 * requires the field on the GenericTable shape (foreign-key embedding
 * uses it). We don't model FKs here — we don't `select(...)` embedded
 * relations from the typed clients in this scaffold.
 */

export type Json = string | number | boolean | null | { [k: string]: Json } | Json[];

export type DocumentSource = "upload" | "camera" | "gmail";
export type DocumentStatus = "pending_ocr" | "ocr_failed" | "ocr_done" | "verified" | "rejected";
export type TransactionDirection = "income" | "expense";
export type IlDocumentType = "tax_invoice" | "receipt" | "tax_invoice_receipt";

type ProfilesRow = {
  user_id: string;
  business_name: string | null;
  business_id: string | null;
  vat_eligible: boolean;
  default_currency: string;
  income_tax_rate_pct: number;
  bituach_leumi_pct: number;
  timezone: string;
  created_at: string;
  updated_at: string;
};

type DocumentsRow = {
  id: string;
  user_id: string;
  source: DocumentSource;
  storage_path: string;
  mime_type: string | null;
  file_hash: string | null;
  file_size_bytes: number | null;
  status: DocumentStatus;
  raw_ocr_text: string | null;
  ocr_error: string | null;
  metadata: Json;
  uploaded_at: string;
  updated_at: string;
};

type TransactionsRow = {
  id: string;
  user_id: string;
  document_id: string | null;
  direction: TransactionDirection;
  doc_type: IlDocumentType;
  doc_number: string | null;
  doc_date: string;
  vendor_name: string | null;
  vendor_business_id: string | null;
  currency: string;
  subtotal: number;
  vat_amount: number;
  vat_rate: number;
  total: number;
  fx_rate: number | null;
  total_ils: number;
  subtotal_ils: number;
  allocation_number: string | null;
  category: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

type FxRatesRow = {
  rate_date: string;
  currency: string;
  rate_to_ils: number;
  source: string;
  fetched_at: string;
};

type GmailIntegrationsRow = {
  user_id: string;
  encrypted_refresh_token: string;
  label_filter: string;
  last_sync_at: string | null;
  last_message_id: string | null;
  created_at: string;
  updated_at: string;
};

type AuditLogRow = {
  id: number;
  user_id: string | null;
  action: string;
  entity: string | null;
  entity_id: string | null;
  ip: string | null;
  user_agent: string | null;
  metadata: Json;
  created_at: string;
};

type AiInferenceLogRow = {
  id: number;
  user_id: string | null;
  document_id: string | null;
  stage: string;
  model: string;
  prompt_hash: string;
  sanitization_applied: boolean;
  input_tokens: number | null;
  output_tokens: number | null;
  latency_ms: number | null;
  error: string | null;
  created_at: string;
};

type VMonthlyTotalsRow = {
  user_id: string;
  month: string;
  direction: TransactionDirection;
  subtotal_ils: number;
  vat_ils: number;
  total_ils: number;
  txn_count: number;
};

type VVatLiabilityRow = {
  user_id: string;
  month: string;
  vat_collected_ils: number;
  vat_deductible_ils: number;
  vat_due_ils: number;
};

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: ProfilesRow;
        Insert: Partial<ProfilesRow> & { user_id: string };
        Update: Partial<ProfilesRow>;
        Relationships: [];
      };
      documents: {
        Row: DocumentsRow;
        Insert: Omit<
          DocumentsRow,
          | "id"
          | "uploaded_at"
          | "updated_at"
          | "metadata"
          | "raw_ocr_text"
          | "ocr_error"
        > & {
          id?: string;
          metadata?: Json;
          uploaded_at?: string;
          updated_at?: string;
          raw_ocr_text?: string | null;
          ocr_error?: string | null;
        };
        Update: Partial<DocumentsRow>;
        Relationships: [];
      };
      transactions: {
        Row: TransactionsRow;
        Insert: Omit<
          TransactionsRow,
          "id" | "total_ils" | "subtotal_ils" | "created_at" | "updated_at"
        > & {
          id?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<TransactionsRow>;
        Relationships: [];
      };
      fx_rates: {
        Row: FxRatesRow;
        Insert: Omit<FxRatesRow, "fetched_at" | "source"> & {
          fetched_at?: string;
          source?: string;
        };
        Update: Partial<FxRatesRow>;
        Relationships: [];
      };
      gmail_integrations: {
        Row: GmailIntegrationsRow;
        Insert: Partial<GmailIntegrationsRow> & {
          user_id: string;
          encrypted_refresh_token: string;
        };
        Update: Partial<GmailIntegrationsRow>;
        Relationships: [];
      };
      audit_log: {
        Row: AuditLogRow;
        Insert: Omit<AuditLogRow, "id" | "created_at"> & {
          id?: number;
          created_at?: string;
        };
        Update: Partial<AuditLogRow>;
        Relationships: [];
      };
      ai_inference_log: {
        Row: AiInferenceLogRow;
        Insert: Omit<AiInferenceLogRow, "id" | "created_at"> & {
          id?: number;
          created_at?: string;
        };
        Update: Partial<AiInferenceLogRow>;
        Relationships: [];
      };
    };
    Views: {
      v_monthly_totals: {
        Row: VMonthlyTotalsRow;
        Relationships: [];
      };
      v_vat_liability: {
        Row: VVatLiabilityRow;
        Relationships: [];
      };
    };
    Functions: Record<string, never>;
    Enums: {
      document_source: DocumentSource;
      document_status: DocumentStatus;
      transaction_direction: TransactionDirection;
      il_document_type: IlDocumentType;
    };
    CompositeTypes: Record<string, never>;
  };
}
