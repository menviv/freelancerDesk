import { UploadClient } from "./upload-client";

export default function UploadPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Capture or upload</h1>
      <p className="text-sm text-muted-foreground">
        Take a photo of a receipt or pick a PDF/image from disk. Files are uploaded directly to
        encrypted storage with a signed URL — they never pass through our app server in the clear.
        OCR runs automatically once the upload completes.
      </p>
      <UploadClient />
    </div>
  );
}
