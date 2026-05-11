import { z } from "zod";

export const GmailConnectInitSchema = z.object({
  label_filter: z.string().min(1).max(120).default("Invoices"),
});
export type GmailConnectInit = z.infer<typeof GmailConnectInitSchema>;

export const GmailCallbackSchema = z.object({
  code: z.string().min(1),
  state: z.string().min(1),
});
export type GmailCallback = z.infer<typeof GmailCallbackSchema>;
