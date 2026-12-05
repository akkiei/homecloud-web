/**
 * Prints an agent access token from the local environment, for testing the
 * agent with curl before login exists (M4).
 *
 *   pnpm dev-token
 *   curl -H "Authorization: Bearer $(pnpm -s dev-token)" http://127.0.0.1:8787/api/v1/shares
 */
import { issueAgentToken } from "@/lib/agent-token";

async function main() {
  const token = await issueAgentToken("owner");
  if (!token) {
    console.error("dev-token: set APP_BASE_URL and AGENT_SIGNING_KEY in .env.local");
    process.exit(1);
  }
  console.log(token.token);
}

main().catch((err: unknown) => {
  console.error("dev-token failed:", err);
  process.exit(1);
});
