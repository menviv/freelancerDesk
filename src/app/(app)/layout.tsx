import Link from "next/link";
import { requireUser } from "@/lib/auth/guards";
import { SignOutButton } from "./sign-out-button";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <div className="min-h-screen">
      <header className="border-b">
        <nav className="container flex h-14 items-center justify-between">
          <div className="flex items-center gap-6">
            <Link href="/dashboard" className="font-semibold">
              FreelanceDesk
            </Link>
            <Link href="/dashboard" className="text-sm hover:underline">
              Dashboard
            </Link>
            <Link href="/documents" className="text-sm hover:underline">
              Documents
            </Link>
            <Link href="/upload" className="text-sm hover:underline">
              Upload
            </Link>
            <Link href="/exports" className="text-sm hover:underline">
              Exports
            </Link>
            <Link href="/settings/integrations" className="text-sm hover:underline">
              Settings
            </Link>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-muted-foreground">{user.email}</span>
            <SignOutButton />
          </div>
        </nav>
      </header>
      <main className="container py-8">{children}</main>
    </div>
  );
}
