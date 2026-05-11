import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm space-y-6">
        <div>
          <h1 className="text-2xl font-semibold">Sign in to FreelanceDesk</h1>
          <p className="text-sm text-muted-foreground">
            Use a magic link or your Google account.
          </p>
        </div>
        <LoginForm />
      </div>
    </div>
  );
}
