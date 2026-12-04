# CLAUDE.md — knowledge

Source for **knowledge.roshanragunath.com**: a public site of cheatsheets and tutorials.
The GitHub repo (`RoshanRagunath/knowledge`) is **public**, so everything committed here is public.

## Stack

| Layer | Choice |
|---|---|
| Site | Docusaurus (TypeScript, classic preset) |
| Hosting | Cloudflare Pages, connected to the GitHub repo |
| Chat | A Pages Function at `functions/api/chat.ts` that calls the Anthropic API |
| Package manager | npm (`package-lock.json`). The apps elsewhere in the workspace use pnpm; this one does not |

## Deploying

**A push to `main` deploys the live site.** Treat a push to `main` as a production deploy and
ask Roshan first. Work on a branch and open a PR: CI (`.github/workflows/ci.yml`) runs the
typecheck and the build, and Pages builds a preview.

After changing dependencies, run `npm install` and commit `package-lock.json`. Pages installs
with `npm ci`, which fails when the lockfile and `package.json` disagree. That mismatch kept
the live site on an old build from 2026-06-21 until 2026-12-04.

## Commands

```bash
npm install
npm run start       # dev server on http://localhost:3000 (runs build-kb first)
npm run build       # production build into build/ (runs build-kb first)
npm run serve       # preview the production build
npm run typecheck   # site + functions. Needs functions/api/kb-content.ts, so run build-kb first
npm run build-kb    # regenerate functions/api/kb-content.ts from docs/
```

## Structure

- `docs/` — the content. Today: `intro.md`, `claude-code/` and `claude-models/`.
- `blog/` — dated articles.
- `src/`, `static/` — theme and assets.
- `functions/api/chat.ts` — the chat endpoint. Its knowledge comes from
  `functions/api/kb-content.ts`, which `scripts/build-kb.mjs` generates from `docs/`.
  The generated file is gitignored. Never edit it by hand.
- `wrangler.toml` — Pages config for local `wrangler pages dev` runs.

`onBrokenLinks: 'throw'` is set, so a broken internal link fails the build.

## Secrets

- Local: copy `.dev.vars.example` to `.dev.vars` (gitignored). Keys: `ANTHROPIC_API_KEY` and the
  optional `N8N_WEBHOOK_URL`.
- Production values live in the Cloudflare Pages dashboard, never in this repo.

## Known gaps

- The chat endpoint is public. Since 2026-12-04 it is rate limited in `functions/api/rate-limit.ts`
  (8 per minute and 40 per day per visitor address, 500 per day in total) and only answers on
  `knowledge.roshanragunath.com` and localhost, so `*.pages.dev` previews get a 403 on chat.
  The limiter uses the Cache API because Pages Functions cannot use the Workers rate limiting
  binding. Its counts are per Cloudflare location and approximate. For a hard limit, add a WAF
  rate limiting rule on `/api/chat` in the dashboard or put Turnstile in front of it.
- The chat system prompt mentions n8n and Betty Blocks content that does not exist yet.
- The social card (`static/img/docusaurus-social-card.jpg`), favicon and logo are still the Docusaurus
  defaults. The unused sample page and illustrations were removed on 2026-12-04.

## Rules

- No customer data, client names or internal Fizor details. The site and the repo are public.
- Dated comparison articles (for example `docs/claude-models/jira-extraction-comparison.md`)
  record what was true on their date. Don't update model names in them.
- Website copy follows Roshan's copy rules in the user-level `CLAUDE.md`.
