/**
 * Prints a bcrypt hash (cost 12) for OWNER_PASSWORD_HASH. The password is
 * read from stdin so it does not end up in shell history.
 *
 *   pnpm hash-password
 */
import { createInterface } from "node:readline/promises";

import { hashPassword } from "@/lib/owner";

async function main() {
  const rl = createInterface({ input: process.stdin, output: process.stderr, terminal: true });
  const password = await rl.question("Password: ");
  rl.close();
  if (password.length < 12) {
    console.error("Use at least 12 characters.");
    process.exit(1);
  }
  const hash = await hashPassword(password);
  console.log("# Vercel environment variable (paste as is):");
  console.log(`OWNER_PASSWORD_HASH=${hash}`);
  console.log("# .env.local: Next.js expands $ even inside quotes, so it must be escaped:");
  console.log(`OWNER_PASSWORD_HASH=${hash.replaceAll("$", "\\$")}`);
}

main().catch((err: unknown) => {
  console.error("hash-password failed:", err);
  process.exit(1);
});
