import { z } from "zod";

/** MIME types we accept for ingestion. Mirrored in the storage bucket. */
export const ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "application/pdf",
] as const;

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MiB

export const UploadInitSchema = z.object({
  filename: z.string().min(1).max(255),
  mime_type: z.enum(ALLOWED_MIME_TYPES),
  size_bytes: z.number().int().positive().max(MAX_UPLOAD_BYTES),
  sha256: z
    .string()
    .regex(/^[a-f0-9]{64}$/, "sha256 must be 64 lowercase hex chars"),
  source: z.enum(["upload", "camera", "gmail"]).default("upload"),
});
export type UploadInit = z.infer<typeof UploadInitSchema>;

export const UploadCompleteSchema = z.object({
  document_id: z.string().uuid(),
});
export type UploadComplete = z.infer<typeof UploadCompleteSchema>;
