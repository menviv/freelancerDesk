/**
 * Deterministic, accountant-friendly filenames:
 *   YYYYMMDD_Vendor_Total_ILS.ext
 *
 * Vendor is sanitized to ASCII-safe chars (no spaces or punctuation that
 * confuses Windows accounting tools); diacritics removed.
 */

export function buildFilename(args: {
  date: string; // YYYY-MM-DD
  vendor: string | null | undefined;
  totalIls: number;
  ext: string; // 'pdf', 'jpg', etc.
}): string {
  const date = args.date.replace(/-/g, "");
  const vendor = sanitizeVendor(args.vendor ?? "Unknown");
  const total = Math.round(args.totalIls).toString();
  const ext = args.ext.replace(/^\.+/, "").toLowerCase();
  return `${date}_${vendor}_${total}_ILS.${ext}`;
}

function sanitizeVendor(s: string): string {
  return s
    .normalize("NFKD")
    // Strip combining marks.
    .replace(/[\u0300-\u036f]/g, "")
    // Strip everything that isn't ASCII letter/digit.
    .replace(/[^A-Za-z0-9]+/g, "")
    .slice(0, 40)
    || "Unknown";
}

export function extFromMime(mime: string | null | undefined): string {
  switch ((mime ?? "").toLowerCase()) {
    case "image/jpeg":
    case "image/jpg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    case "image/heic":
    case "image/heif":
      return "heic";
    case "application/pdf":
      return "pdf";
    default:
      return "bin";
  }
}
