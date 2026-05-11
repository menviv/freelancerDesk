"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CameraCapture } from "@/components/upload/camera-capture";
import { ALLOWED_MIME_TYPES, MAX_UPLOAD_BYTES } from "@/lib/validation/upload";

export function UploadClient() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);

  async function handleBlob(blob: Blob, filename: string, source: "upload" | "camera") {
    setErr(null);
    setBusy(true);
    setProgress("Hashing…");
    try {
      if (!(ALLOWED_MIME_TYPES as readonly string[]).includes(blob.type)) {
        setErr(`Unsupported type: ${blob.type}`);
        return;
      }
      if (blob.size > MAX_UPLOAD_BYTES) {
        setErr(`File too large (${(blob.size / 1024 / 1024).toFixed(1)} MB)`);
        return;
      }

      const sha256 = await sha256Hex(await blob.arrayBuffer());

      setProgress("Requesting signed URL…");
      const init = await fetch("/api/ingest/upload", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          filename,
          mime_type: blob.type,
          size_bytes: blob.size,
          sha256,
          source,
        }),
      });
      if (!init.ok) {
        if (init.status === 409) {
          setErr("This document was already uploaded.");
          return;
        }
        setErr(`Upload init failed: ${init.status}`);
        return;
      }
      const { documentId, signedUrl, token } = (await init.json()) as {
        documentId: string;
        signedUrl: string;
        token: string;
      };

      setProgress("Uploading to encrypted bucket…");
      const put = await fetch(signedUrl, {
        method: "PUT",
        headers: {
          "content-type": blob.type,
          authorization: `Bearer ${token}`,
        },
        body: blob,
      });
      if (!put.ok) {
        setErr(`Upload failed: ${put.status}`);
        return;
      }

      setProgress("Queuing OCR…");
      await fetch("/api/ingest/upload/complete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ document_id: documentId }),
      });

      router.push(`/documents/${documentId}/verify`);
      router.refresh();
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    void handleBlob(file, file.name, "upload");
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>From your device</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <input
            ref={fileInputRef}
            type="file"
            accept={ALLOWED_MIME_TYPES.join(",")}
            onChange={onFile}
            disabled={busy}
            className="block w-full text-sm"
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Camera</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <CameraCapture
            disabled={busy}
            onCapture={(blob) =>
              handleBlob(
                blob,
                `camera_${new Date().toISOString().replace(/[:.]/g, "-")}.jpg`,
                "camera",
              )
            }
          />
        </CardContent>
      </Card>

      <div className="md:col-span-2">
        {progress ? <p className="text-sm text-muted-foreground">{progress}</p> : null}
        {err ? <p className="text-sm text-destructive">{err}</p> : null}
      </div>
    </div>
  );
}

async function sha256Hex(buf: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
