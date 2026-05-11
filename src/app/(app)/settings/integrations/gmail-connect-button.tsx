"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export function GmailConnectButton() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function start() {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/integrations/gmail/start");
      if (!res.ok) {
        setErr(`Failed: ${res.status}`);
        return;
      }
      const { url } = (await res.json()) as { url: string };
      window.location.href = url;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <Button onClick={start} disabled={busy} variant="outline">
        {busy ? "Redirecting…" : "Connect Gmail"}
      </Button>
      {err ? <p className="text-sm text-destructive">{err}</p> : null}
    </div>
  );
}
