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

## Next.js 16 notes

This project uses Next.js 16. `AGENTS.md` (written by Next.js) points to the version-matched docs
in `node_modules/next/dist/docs/`. Middleware is now `proxy.ts`.
