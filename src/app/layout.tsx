import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import "./globals.css";

export const metadata: Metadata = {
  title: "FreelanceDesk",
  description: "Security-first freelance ops with 2026 Israeli tax compliance.",
  applicationName: "FreelanceDesk",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "FreelanceDesk", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0a0a0a",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Read CSP nonce set by middleware. If no middleware ran (e.g. static
  // asset path matched), nonce will be empty — that's fine, no inline
  // scripts will need it.
  const nonce = (await headers()).get("x-csp-nonce") ?? undefined;
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        {/* Pass the nonce to any inline script Next.js streams for hydration. */}
        {nonce ? <meta name="csp-nonce" content={nonce} /> : null}
        <div className="min-h-screen bg-background text-foreground">{children}</div>
      </body>
    </html>
  );
}
