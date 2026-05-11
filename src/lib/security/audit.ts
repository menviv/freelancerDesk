import "server-only";
import type { Json } from "@/types/database";
import { adminSupabase } from "@/lib/supabase/admin";

export type AuditEvent = {
  user_id: string | null;
  action: string;
  entity?: string | null;
  entity_id?: string | null;
  ip?: string | null;
  user_agent?: string | null;
  metadata?: Json;
};

/** Best-effort write to audit_log. Never throws — auditing must not break a request. */
export async function audit(event: AuditEvent): Promise<void> {
  try {
    await adminSupabase()
      .from("audit_log")
      .insert({
        user_id: event.user_id,
        action: event.action,
        entity: event.entity ?? null,
        entity_id: event.entity_id ?? null,
        ip: event.ip ?? null,
        user_agent: event.user_agent ?? null,
        metadata: event.metadata ?? {},
      });
  } catch (e) {
    console.warn("audit_log write failed", e);
  }
}

/** Pull commonly-needed request metadata for audit calls. */
export function requestMeta(req: Request): { ip: string | null; user_agent: string | null } {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    null;
  return { ip, user_agent: req.headers.get("user-agent") };
}
