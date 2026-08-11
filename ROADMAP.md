# Roadmap — Connectivity Scanner

## Shipped (0.1)
- [x] DNS / TCP / HTTP reachability + redirect resolution
- [x] TLS handshake, protocol, hostname & expiry checks
- [x] Performance timing (connect / TTFB / total)
- [x] Security-header + hygiene analysis with prioritized fixes
- [x] Web UI + `POST /api/scan`
- [x] CLI with `--min-grade` / `--json`
- [x] GitHub Action wrapper over the CLI
- [x] Redirect-chain SSRF guard + unit tests

## Next
- [ ] Shareable report permalinks (30-day TTL, same pattern as MCP scanner)
- [ ] SVG status badge for READMEs
- [ ] Scheduled re-scans + drift alerts (opt-in, email capture)

## Later
- [ ] Multi-region scanning
- [ ] Diff two scans over time
- [ ] Bulk endpoint lists / uptime board
