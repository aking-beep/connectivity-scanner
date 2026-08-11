"use client";

import { useState } from "react";

export function Feedback({ reportId }: { reportId?: string }) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await fetch("/api/feedback", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message, email: email || undefined, reportId, sentiment: "idea" }),
      });
      setSent(true);
    } catch {
      setSent(true);
    } finally {
      setLoading(false);
    }
  }

  if (!open) {
    return (
      <button type="button" className="btn-ghost text-xs" onClick={() => setOpen(true)}>
        Send feedback
      </button>
    );
  }

  return (
    <div className="card p-4 max-w-md">
      {sent ? (
        <p className="text-sm text-good">Thanks — feedback received.</p>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <div className="text-sm font-semibold">Tell us what to fix or add</div>
          <textarea className="input font-mono min-h-[90px]" required value={message} onChange={(e) => setMessage(e.target.value)} placeholder="A bad score, a missing check, an idea…" />
          <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email (optional, if you want a reply)" />
          <div className="flex gap-2">
            <button type="submit" className="btn-primary text-sm" disabled={loading}>{loading ? "Sending…" : "Send"}</button>
            <button type="button" className="btn-ghost text-sm" onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </form>
      )}
    </div>
  );
}
