# CLAUDE.md — Connectivity Scanner

Context for AI agents working in this repo. Read this first.

## What this is
A free developer tool (**ARC Labs 0.1**) that scans an endpoint (URL or host) for reachability, TLS,
performance, security headers, and hygiene, then grades it and suggests fixes.
Next.js 15 (App Router) + TypeScript + Tailwind. Deploys to Vercel. MIT licensed.
Server-side probes only; no LLM calls.

## Homes
- Google Drive: `ARC Transformation/ARC Labs (Free)/connectivity-scanner` (canonical Labs folder, open in Cursor here)
- GitHub: `https://github.com/aking-beep/connectivity-scanner`

## Commands
- `npm install` — install deps
- `npm run dev` — dev server at localhost:3000
- `npm run build` — production build
- `npm run typecheck` — `tsc --noEmit`
- `npm run scan -- <url>` — CLI scan

## Architecture
UI (`app/page.tsx`) → `POST /api/scan` → `lib/scan/scan.ts` orchestrator:
1. `lib/scan/ssrf.ts` — normalize target + block private/internal addresses (runs first)
2. `lib/scan/scan.ts` — DNS/TCP/TLS/HTTP probes → per-category `CheckResult[]`
3. `lib/scan/scoring.ts` + `grades.ts` — weighted category scores, overall grade
4. `lib/scan/markdown.ts` — Markdown export

`lib/scan/types.ts` holds shared shapes — start there.
`ScanReport` is the single object the API returns and the UI renders.
The access gate (`lib/access/*`) mirrors the MCP scanner / Prompt Reviewer.

## Conventions
- Path alias `@/*` → repo root
- Node runtime for API routes (`export const runtime = "nodejs"`) — needs `node:tls`/`node:net`
- Check scoring: pass=1, warn=0.5, fail=0, skip=excluded
- Match ARC Labs UX patterns (card / pill / gauge / grade badge)

## Honest limits
A scan is a point-in-time view from one vantage. Never claim it's a pentest.
Always refuse private/internal targets — the SSRF guard must run before any probe.
