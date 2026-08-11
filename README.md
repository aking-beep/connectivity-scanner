# Connectivity Scanner

**ARC Labs 0.1 · Release #3** — Free · Open Source · Community Project

Free developer tool that answers one question: **is this endpoint reachable, secure, and fast?**

Paste a URL or hostname and get an overall score (0–100), letter grade, and per-category checks for
reachability, TLS/certificate, performance, security headers, and hygiene — plus **prioritized,
copy-pasteable fixes**.

Repo: https://github.com/aking-beep/connectivity-scanner
Live: https://connectivity-scanner.vercel.app
Labs home (Google Drive): `ARC Transformation/ARC Labs (Free)/connectivity-scanner`
Website: https://arc-website-pi-five.vercel.app/labs/connectivity-scanner
Sister tools: [MCP Conformance Scanner](https://github.com/aking-beep/mcp-conformance-scanner) · [Prompt Reviewer](https://github.com/aking-beep/prompt-reviewer)

---

## What it does

- **Reachability** — DNS resolution, TCP connect, HTTP status, redirect-chain resolution
- **TLS / certificate** — handshake, protocol version, hostname match, days-to-expiry
- **Performance** — connect latency, time-to-first-byte, total response time
- **Security headers** — HSTS, CSP, X-Content-Type-Options, X-Frame-Options, Referrer-Policy
- **Hygiene** — HTTP→HTTPS upgrade, server version-banner leaks, unsafe wildcard CORS
- Export **Markdown** / **JSON**; CLI with `--min-grade` for CI gating; **GitHub Action** wrapper

No stored data by default. SSRF-guarded: private / internal addresses are refused. Only scan
endpoints you own or are authorized to test.

**Access gate:** clicking **Scan endpoint** unlocks results after the same one-time signup used by
the other ARC Labs tools (first name, last name, email, company). The API refuses scans without a
valid access token. Email capture for saving a report is entirely optional.

---

## Quick start

```bash
npm install
npm run dev
# → http://localhost:3000

# CLI
npm run scan -- https://example.com
npm run scan -- example.com --json
npm run scan -- example.com --min-grade=B   # exit 1 if below B
```

### GitHub Action

```yaml
- uses: aking-beep/connectivity-scanner@main
  with:
    target: https://example.com
    min-grade: B
```

### Deploy to Vercel

Import the GitHub repo → set `ACCESS_GATE_SECRET` → Deploy. No other env vars required for core scanning.

---

## API

```http
POST /api/scan
Authorization: Bearer <access-token>
Content-Type: application/json

{ "target": "https://example.com" }
```

Returns a `ScanReport` with `overall`, `categories`, `recommendations`, `http`, `tls`, and `timing`.

---

## Where the code lives

| Location | Role |
|----------|------|
| Google Drive `ARC Labs (Free)/connectivity-scanner` | Canonical Labs project home (open in Cursor here) |
| GitHub `aking-beep/connectivity-scanner` | Public source of truth |
| `~/Projects/connectivity-scanner` | Optional local git working copy |

---

## Honest limits

A scan reflects what the server exposed at scan time from our vantage point. Results can vary by
region, CDN edge, and caching. Re-scan after DNS, certificate, or header changes. A passing grade
is not a penetration test — pair it with real security testing before production.

## License

MIT © ARC Transformation Group
