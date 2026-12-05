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

Copy [.env.example](.env.example) to `.env.local` for local development. Never commit real values.

## Next.js 16 notes

This project uses Next.js 16. `AGENTS.md` (written by Next.js) points to the version-matched docs
in `node_modules/next/dist/docs/`. Middleware is now `proxy.ts`.
