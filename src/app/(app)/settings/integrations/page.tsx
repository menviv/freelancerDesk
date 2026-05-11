import { createServerSupabase } from "@/lib/supabase/server";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { GmailConnectButton } from "./gmail-connect-button";

export default async function IntegrationsPage() {
  const supabase = await createServerSupabase();
  const { data: gmail } = await supabase
    .from("gmail_integrations")
    .select("label_filter, last_sync_at, created_at")
    .maybeSingle();

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Integrations</h1>

      <Card>
        <CardHeader>
          <CardTitle>Gmail</CardTitle>
          <CardDescription>
            Connect a Gmail label so FreelanceDesk can pull invoices automatically. The OAuth
            refresh token is encrypted at rest with pgcrypto and never reaches the browser.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {gmail ? (
            <div className="text-sm">
              <p>
                Connected. Watching label{" "}
                <code className="rounded bg-muted px-1">{gmail.label_filter}</code>.
              </p>
              <p className="text-xs text-muted-foreground">
                Last sync: {gmail.last_sync_at ? new Date(gmail.last_sync_at).toLocaleString() : "never"}
              </p>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Not connected.</p>
          )}
          <GmailConnectButton />
        </CardContent>
      </Card>
    </div>
  );
}
