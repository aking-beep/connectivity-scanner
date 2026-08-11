"use client";

import { useState } from "react";

export type ScanFormValues = {
  target: string;
};

export function ScanForm({
  loading,
  onSubmit,
}: {
  loading: boolean;
  onSubmit: (values: ScanFormValues) => void;
}) {
  const [target, setTarget] = useState("");

  return (
    <form
      className="card p-5 space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ target });
      }}
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-sm font-semibold text-ink">Scan an endpoint</div>
          <div className="text-xs text-sub mt-0.5">
            Enter a URL or hostname. We check DNS, TCP, TLS, redirects, latency, and security headers from the server.
          </div>
        </div>
        <button
          type="button"
          className="btn-ghost text-xs"
          onClick={() => setTarget("example.com")}
        >
          Load sample
        </button>
      </div>

      <div>
        <label className="text-xs text-sub">URL or hostname</label>
        <input
          className="input mt-1 font-mono"
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          placeholder="https://api.example.com  ·  example.com  ·  example.com:8443"
          required
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="btn-primary" disabled={loading || !target.trim()}>
          {loading ? "Scanning…" : "Scan endpoint"}
        </button>
        <p className="text-[11px] text-sub">
          Only scan endpoints you own or have permission to test. Private / internal addresses are refused.
        </p>
      </div>
    </form>
  );
}
