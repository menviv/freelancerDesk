"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

/**
 * Mobile-first camera capture component.
 *
 * - Prefers the rear camera (`facingMode: "environment"`).
 * - Captures a still frame at native resolution.
 * - Compresses to JPEG at quality 0.85 before handing back to the parent so
 *   we don't ship a 12 MB DSLR raw to the server.
 * - Stops the media stream the moment we get a frame so the camera light
 *   turns off as soon as possible.
 */
export function CameraCapture(props: {
  onCapture: (blob: Blob) => void | Promise<void>;
  disabled?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [streaming, setStreaming] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    return () => stopStream();
  }, []);

  async function startCamera() {
    setErr(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setStreaming(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to access camera");
    }
  }

  function stopStream() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setStreaming(false);
  }

  async function snap() {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/jpeg", 0.85),
    );
    if (!blob) return;
    stopStream();
    await props.onCapture(blob);
  }

  return (
    <div className="space-y-3">
      <div className="aspect-[3/4] w-full overflow-hidden rounded border bg-black">
        <video ref={videoRef} className="h-full w-full object-cover" muted playsInline />
      </div>
      <div className="flex gap-2">
        {!streaming ? (
          <Button type="button" onClick={startCamera} disabled={props.disabled}>
            Start camera
          </Button>
        ) : (
          <>
            <Button type="button" onClick={snap} disabled={props.disabled}>
              Capture
            </Button>
            <Button type="button" variant="outline" onClick={stopStream}>
              Stop
            </Button>
          </>
        )}
      </div>
      {err ? <p className="text-sm text-destructive">{err}</p> : null}
    </div>
  );
}
