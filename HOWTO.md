# How to use the Connectivity Scanner

## In the browser
1. Open the app (local `npm run dev`, or the live site).
2. Paste a URL or hostname — `https://api.example.com`, `example.com`, or `example.com:8443`.
3. Click **Scan endpoint**. First time, complete the one-time signup to unlock the report.
4. Read the grade, category cards, and **Recommendations**. Copy Markdown or download JSON.
5. (Optional) Email yourself a copy or subscribe to updates — scanning never requires this.

## From the command line (great for CI)
```bash
npm install
npm run scan -- https://example.com                # human-readable Markdown
npm run scan -- example.com --json                 # machine-readable JSON
npm run scan -- example.com --min-grade=B          # exit 1 if below grade B
```
Wire the last form into CI to fail a build when an endpoint regresses.

### GitHub Action
```yaml
- uses: aking-beep/connectivity-scanner@main
  with:
    target: https://example.com
    min-grade: B
```

## Via the API
```bash
curl -X POST https://<your-deploy>/api/scan \
  -H "authorization: Bearer <access-token>" \
  -H "content-type: application/json" \
  -d '{"target":"https://example.com"}'
```

## Rules of the road
- Only scan endpoints you own or are authorized to test.
- Private/internal addresses (RFC1918, loopback, link-local, cloud metadata) are refused by design.
- Results are a point-in-time view; re-scan after DNS / cert / header changes.
