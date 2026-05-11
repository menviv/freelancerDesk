import { z } from "zod";

export const DocumentSourceSchema = z.enum(["upload", "camera", "gmail"]);
export const DocumentStatusSchema = z.enum([
  "pending_ocr",
  "ocr_failed",
  "ocr_done",
  "verified",
  "rejected",
]);

export const DocumentSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  source: DocumentSourceSchema,
  storage_path: z.string().min(1),
  mime_type: z.string().nullable(),
  file_hash: z.string().nullable(),
  file_size_bytes: z.number().int().nullable(),
  status: DocumentStatusSchema,
  raw_ocr_text: z.string().nullable(),
  ocr_error: z.string().nullable(),
  metadata: z.record(z.unknown()).default({}),
  uploaded_at: z.string(),
  updated_at: z.string(),
});
export type DocumentRow = z.infer<typeof DocumentSchema>;
