export default function Home() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 px-6 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-center">
      <h1 className="text-3xl font-semibold tracking-tight">HomeCloud</h1>
      <p className="max-w-sm text-base text-zinc-600 dark:text-zinc-400">
        Your laptop&apos;s shared folders, from anywhere. Sign-in arrives in a later milestone.
      </p>
    </main>
  );
}
