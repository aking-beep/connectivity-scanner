# Changelog

## 0.1.0 — 2026-08-11
- Initial release: connectivity scan engine, web UI, API, CLI
- GitHub Action + CLI `--report` / `--github-output`
- Redirect-chain SSRF guard, HSTS max-age / CSP unsafe-inline / Permissions-Policy checks
- Unit tests for SSRF, scoring, and grade bands
- Categories: reachability, TLS/certificate, performance, security headers, hygiene
- SSRF guard (refuses private/internal targets)
- Markdown / JSON export and prioritized recommendations
- Access gate + optional email capture (shared ARC Labs pattern)
