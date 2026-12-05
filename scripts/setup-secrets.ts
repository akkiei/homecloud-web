/**
 * Generates the web app's secrets. Paste the first block into Vercel's
 * environment variables (or .env.local), and give AGENT_PUBLIC_KEY to the
 * laptop agent. Nothing is written to disk.
 *
 *   pnpm setup-secrets
 */
import { randomBytes } from "node:crypto";

import { exportJWK, generateKeyPair } from "jose";

async function main() {
  const { publicKey, privateKey } = await generateKeyPair("EdDSA", { crv: "Ed25519", extractable: true });
  const privateJwk = await exportJWK(privateKey);
  const publicJwk = await exportJWK(publicKey);

  console.log("# Web app environment (keep secret)");
  console.log(`AGENT_SIGNING_KEY='${JSON.stringify(privateJwk)}'`);
  console.log(`SESSION_SECRET=${randomBytes(32).toString("base64url")}`);
  console.log("");
  console.log("# Laptop agent (public, safe to share)");
  console.log(`AGENT_PUBLIC_KEY=${publicJwk.x}`);
  console.log("# Until pairing lands (M4): HomeCloud.exe -import-web-public-key <AGENT_PUBLIC_KEY>");
}

main().catch((err: unknown) => {
  console.error("setup-secrets failed:", err);
  process.exit(1);
});
