# homecloud-web

The HomeCloud website on Vercel: login, laptop online status, and the file browser UI. File bytes
never pass through Vercel; the browser talks to the laptop agent (separate `homecloud-agent`
repo) through its Cloudflare tunnel. The full design is in [docs/plan.md](docs/plan.md).

## Requirements

- Node 22 (see `.nvmrc`; run `nvm use`)
- pnpm 9 (pinned in `package.json`)
- This repo's `.npmrc` uses the public npm registry, so a global registry setting does not apply here.

## Commands

| Command | Does |
| --- | --- |
| `pnpm dev` | Starts the dev server on http://localhost:3000 |
| `pnpm check` | Lint, typecheck, tests |
| `pnpm build` | Production build |
| `pnpm setup-secrets` | Prints a new `AGENT_SIGNING_KEY`, `SESSION_SECRET` and the agent's public key |
| `pnpm dev-token` | Prints an agent access token from `.env.local`, for testing the agent with curl |
| `pnpm hash-password` | Prints `OWNER_PASSWORD_HASH` for a password typed on stdin |

## Local development

Copy [.env.example](.env.example) to `.env.local` and fill it with `pnpm setup-secrets` and
`pnpm hash-password`. Never commit real values. In `.env.local`, write every `$` in the password
hash as `\$`: Next.js expands `$` even inside quotes, which would empty the hash.

Without `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`, `pnpm dev` keeps status, pairing
codes and rate limits in memory (lost on restart). A production build refuses to run without them
and answers 503.

To try the site with an agent on the same computer, run the agent with `-local-only` (see the
agent's README). Development builds then accept its `http://127.0.0.1:8787` address.

## Deploying to Vercel

1. Import this repo in Vercel (framework: Next.js) and pick a free subdomain, such as
   `homecloud-you.vercel.app`.
2. Add Redis: in the project, open **Storage → Create Database** and pick the Upstash Redis option
   from the Marketplace (free plan). It sets `KV_REST_API_URL` and `KV_REST_API_TOKEN`. If you
   can't find it, create a free database at [console.upstash.com](https://console.upstash.com)
   and add its REST URL and token as `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.
   The site accepts either pair.
3. Locally, run `pnpm setup-secrets` and `pnpm hash-password`. In Vercel → Settings →
   Environment Variables, set:

   | Variable | Value |
   | --- | --- |
   | `APP_BASE_URL` | The site's origin, such as `https://homecloud-you.vercel.app` (no trailing slash) |
   | `OWNER_USERNAME` | Your login name |
   | `OWNER_PASSWORD_HASH` | From `pnpm hash-password`, pasted unchanged (no `\$` escaping on Vercel) |
   | `SESSION_SECRET` | From `pnpm setup-secrets` |
   | `AGENT_SIGNING_KEY` | From `pnpm setup-secrets` (the whole JSON) |
   | `OWNER_TOTP_SECRET` | Optional base32 secret; login then asks for a 6-digit code |

4. Turn on Vercel's Deployment Protection for **preview** deployments only, so the production site
   stays reachable from your phone.
5. Redeploy, sign in, open **Settings → Pair laptop**, and enter the address and code on the laptop's
   setup page.

If you lose your phone: use **Settings → Sign out everywhere** from another device, then change the
password (new `OWNER_PASSWORD_HASH`, redeploy). Re-pairing the laptop with a new code replaces its
key. Failed and successful logins are written to the Vercel function log with the client IP.

## Security notes

- The tunnel URL is public. Every file request needs a 15-minute access token from this site, or a
  10-minute signed link bound to one file and one operation.
- The site never handles file bytes. It stores only the agent key's SHA-256 hash, the agent's
  status, pairing codes, rate-limit counters and the session version.
- The CSP allows file traffic and images from any `https:` origin, because the quick-tunnel host
  changes on every start. Scripts are same-origin only.

## Next.js 16 notes

This project uses Next.js 16. `AGENTS.md` (written by Next.js) points to the version-matched docs
in `node_modules/next/dist/docs/`. Middleware is now `proxy.ts`.
