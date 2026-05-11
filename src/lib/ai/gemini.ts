import "server-only";
import { GoogleGenAI } from "@google/genai";
import { serverEnv } from "@/lib/env";

let _client: GoogleGenAI | null = null;

/** Lazily-constructed Gemini client. Throws if GEMINI_API_KEY isn't set. */
export function geminiClient(): GoogleGenAI {
  if (_client) return _client;
  const env = serverEnv();
  if (!env.GEMINI_API_KEY) {
    throw new Error(
      "GEMINI_API_KEY is not set. Add it to .env.local before invoking the AI pipeline.",
    );
  }
  _client = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  return _client;
}

export function geminiModelName(): string {
  return serverEnv().GEMINI_MODEL;
}
