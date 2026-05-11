import { expect, test } from "@playwright/test";

/**
 * Smoke test: app boots, shows the login page for an unauthenticated user.
 *
 * Full upload→verify→commit→export coverage requires a Supabase test project
 * + seeded user, which is left as a follow-up. The skeleton below is wired
 * (commented) so a future PR can fill in the credentials and turn it on.
 */

test("home redirects unauthenticated users to /login", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: /Sign in/i })).toBeVisible();
});

test.skip("upload → verify → commit → export (full happy path)", async () => {
  // Implement once the Supabase test project credentials are wired into CI.
  // 1. Sign in via OTP fixture.
  // 2. Visit /upload, attach a fixture PDF.
  // 3. Wait for /documents/[id]/verify, edit one field, commit.
  // 4. Visit /exports, download the ZIP, assert content-type + non-empty body.
});
