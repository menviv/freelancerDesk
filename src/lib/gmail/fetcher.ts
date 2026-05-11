import "server-only";

/**
 * GmailFetcher — abstract interface for "given a user's refresh token, hand
 * me back any new invoice attachments since last sync".
 *
 * This scaffold ships a deterministic FIXTURE implementation so the rest of
 * the pipeline (cron route, ingestion, OCR, verify UI, exports) can be
 * exercised end-to-end without a real Gmail account or live OAuth flow.
 *
 * Swap in `RealGmailFetcher` (calls google.gmail v1 messages.list +
 * messages.attachments.get) for production. The interface is what the cron
 * route depends on; the concrete class never leaks.
 */

export type FetchedAttachment = {
  filename: string;
  mimeType: string;
  bytes: Uint8Array;
  /** Stable ID — used to dedupe and to set documents.metadata.source_id. */
  sourceId: string;
  /** Human-readable subject line, for the audit log. */
  subject: string;
};

export interface GmailFetcher {
  fetchSince(args: {
    refreshToken: string;
    label: string;
    sinceIso?: string | null;
  }): Promise<{ attachments: FetchedAttachment[]; lastMessageId: string | null }>;
}

/** No-op deterministic fetcher used in dev / tests / first-run scaffolding. */
export class FixtureGmailFetcher implements GmailFetcher {
  async fetchSince(): Promise<{ attachments: FetchedAttachment[]; lastMessageId: string | null }> {
    // Returns no new messages by default. Tests can subclass / mock.
    return { attachments: [], lastMessageId: null };
  }
}

/** Default exported factory — production code should swap this in env-aware fashion. */
export function defaultGmailFetcher(): GmailFetcher {
  return new FixtureGmailFetcher();
}
