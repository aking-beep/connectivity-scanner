"use client";

import { useState } from "react";

// Optional: save a copy of the report / get notified of updates.
// Scanning remains free without this.
export function EmailCapture({ reportId }: { reportId?: string }) {
  const [email, setEmail] = useState("");
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await fetch("/api/subscribe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, reportId }),
      });
      setDone(true);
    } catch {
      setDone(true);
    } finally {
      setLoading(false);
    }
  }

  if (done) return <p className="text-sm text-good">Saved — we&apos;ll email updates to {email}.</p>;

  return (
    <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
      <input className="input max-w-xs" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" />
      <button type="submit" className="btn-ghost text-sm" disabled={loading}>
        {loading ? "Saving…" : "Email me this report"}
      </button>
    </form>
  );
}
