import { Suspense } from "react";

import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in · HomeCloud" };

export default function LoginPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-5 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <div className="w-full max-w-sm">
        <h1 className="mb-6 text-center text-2xl font-semibold tracking-tight">HomeCloud</h1>
        <Suspense>
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}
