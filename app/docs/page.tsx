import Link from "next/link";

export default function DocsPage() {
  return (
    <main className="min-h-screen">
      <div className="mx-auto max-w-3xl px-4 py-10 space-y-8">
        <Link href="/" className="text-sm text-sub hover:text-ink">← Connectivity Scanner</Link>
        <h1 className="text-3xl font-bold">Docs &amp; how-to</h1>

        <section className="card p-5 space-y-3 text-sm leading-relaxed text-sub">
          <h2 className="text-ink font-semibold text-base">What it checks</h2>
          <p>
            The scanner probes an endpoint from the server side and grades five categories:
            <strong className="text-ink"> reachability</strong> (DNS, TCP, HTTP, redirect resolution),
            <strong className="text-ink"> TLS</strong> (handshake, protocol version, hostname match, expiry window),
            <strong className="text-ink"> performance</strong> (connect latency, time-to-first-byte, total),
            <strong className="text-ink"> security headers</strong> (HSTS, CSP, nosniff, frame, referrer, Permissions-Policy), and
            <strong className="text-ink"> hygiene</strong> (HTTP→HTTPS upgrade, version-banner leaks, unsafe CORS).
          </p>
          <p>It never runs authenticated actions and refuses targets that resolve to private / internal addresses.</p>
        </section>

        <section className="card p-5 space-y-3 text-sm leading-relaxed text-sub">
          <h2 className="text-ink font-semibold text-base">How scoring works</h2>
          <ul className="list-disc pl-5 space-y-1">
            <li>Each check is pass / warn / fail (skip when not applicable).</li>
            <li>pass = 1, warn = 0.5, fail = 0 inside a weighted category average.</li>
            <li>Category weights: Reachability 30%, TLS 26%, Headers 22%, Performance 12%, Hygiene 10%.</li>
            <li>Overall grade uses the shared ARC Labs letter bands (A+ … F).</li>
          </ul>
        </section>

        <section className="card p-5 space-y-3 text-sm leading-relaxed text-sub">
          <h2 className="text-ink font-semibold text-base">How to use it</h2>
          <ol className="list-decimal pl-5 space-y-1">
            <li>Paste a URL or hostname (e.g. <code>https://api.example.com</code>) and click <strong className="text-ink">Scan endpoint</strong>.</li>
            <li>Unlock the report with the one-time signup (same across ARC Labs tools).</li>
            <li>Read the category cards and prioritized recommendations; copy Markdown or download JSON.</li>
            <li>Only scan endpoints you own or are authorized to test.</li>
          </ol>
        </section>

        <section className="card p-5 space-y-3 text-sm leading-relaxed text-sub">
          <h2 className="text-ink font-semibold text-base">CLI</h2>
          <pre className="rounded-xl bg-bg border border-line p-3 text-xs font-mono text-ink overflow-x-auto">{`npm run scan -- https://example.com
npm run scan -- example.com --json
npm run scan -- example.com --min-grade=B   # exit 1 if below B (CI gate)`}</pre>
        </section>

        <section className="card p-5 space-y-3 text-sm leading-relaxed text-sub">
          <h2 className="text-ink font-semibold text-base">API</h2>
          <pre className="rounded-xl bg-bg border border-line p-3 text-xs font-mono text-ink overflow-x-auto">{`POST /api/scan
Authorization: Bearer <access-token>
{ "target": "https://example.com" }`}</pre>
        </section>
      </div>
    </main>
  );
}
