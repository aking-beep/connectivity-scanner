"use client";

import { useState } from "react";
import type { ScanReport } from "@/lib/scan/types";
import { reportToMarkdown } from "@/lib/scan/markdown";
import { EmailCapture } from "./EmailCapture";
import { Feedback } from "./Feedback";
import { Gauge, GradeBadge, ScoreBar, colorForScore, statusMeta } from "./visuals";

export function Report({ report }: { report: ScanReport }) {
  const [copied, setCopied] = useState<string | null>(null);
  const md = reportToMarkdown(report);

  async function copy(text: string, tag: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(tag);
      setTimeout(() => setCopied(null), 1600);
    } catch {
      /* ignore */
    }
  }

  function download(filename: string, body: string, type: string) {
    const blob = new Blob([body], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  const tls = report.tls;

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="card p-6">
        <div className="flex flex-wrap items-center gap-6">
          <GradeBadge grade={report.overall.grade} />
          <Gauge score={report.overall.score} label="overall" />
          <div className="min-w-0 flex-1 space-y-3">
            <div>
              <div className="text-lg font-semibold break-all">{report.host}</div>
              <div className="text-sm text-sub break-all">
                {report.finalUrl} · {report.createdAt}
              </div>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <Metric
                label="HTTP"
                value={report.http.reachable ? String(report.http.status ?? "—") : "unreachable"}
                color={report.http.status && report.http.status < 400 ? "#35d0a5" : "#f0554d"}
              />
              <Metric
                label="TLS"
                value={tls.enabled ? tls.protocol ?? "on" : "off"}
                color={tls.enabled ? "#35d0a5" : "#f0554d"}
              />
              <Metric
                label="Cert expiry"
                value={tls.daysToExpiry !== undefined ? `${tls.daysToExpiry}d` : "—"}
                color={
                  tls.daysToExpiry === undefined
                    ? "#93a0b7"
                    : tls.daysToExpiry < 15
                      ? "#f0554d"
                      : tls.daysToExpiry < 30
                        ? "#f0b23a"
                        : "#35d0a5"
                }
              />
              <Metric
                label="TTFB"
                value={report.timing.ttfbMs !== undefined ? `${report.timing.ttfbMs}ms` : "—"}
                color={
                  report.timing.ttfbMs === undefined
                    ? "#93a0b7"
                    : report.timing.ttfbMs < 600
                      ? "#35d0a5"
                      : report.timing.ttfbMs < 1500
                        ? "#f0b23a"
                        : "#f0554d"
                }
              />
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          <button className="btn-ghost" onClick={() => copy(md, "md")}>
            {copied === "md" ? "Copied" : "Copy Markdown"}
          </button>
          <button className="btn-ghost" onClick={() => download(`connectivity-${report.host}.md`, md, "text/markdown")}>
            Download .md
          </button>
          <button
            className="btn-ghost"
            onClick={() => download(`connectivity-${report.host}.json`, JSON.stringify(report, null, 2), "application/json")}
          >
            Download JSON
          </button>
        </div>
      </div>

      {report.http.redirectChain.length > 1 && (
        <div className="card p-4">
          <div className="font-semibold mb-2 text-sm">Redirect chain</div>
          <ol className="text-xs font-mono text-sub space-y-1">
            {report.http.redirectChain.map((u, i) => (
              <li key={i} className="break-all">
                <span className="text-brand">{i + 1}.</span> {u}
              </li>
            ))}
          </ol>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        {report.categories
          .filter((c) => c.checks.some((k) => k.status !== "skip"))
          .map((cat) => (
            <div key={cat.category} className="card p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="font-semibold">{cat.label}</div>
                <div className="text-sm font-mono" style={{ color: colorForScore(cat.score) }}>
                  {cat.score}/100
                </div>
              </div>
              <ScoreBar score={cat.score} />
              <ul className="space-y-2">
                {cat.checks
                  .filter((k) => k.status !== "skip")
                  .map((c) => {
                    const m = statusMeta(c.status);
                    return (
                      <li key={c.id} className="flex items-start gap-2 text-sm">
                        <span className="mt-0.5 font-bold" style={{ color: m.color }}>
                          {m.glyph}
                        </span>
                        <div className="min-w-0">
                          <div className="font-medium text-ink">{c.label}</div>
                          <div className="text-sub text-xs leading-relaxed break-words">{c.detail}</div>
                        </div>
                      </li>
                    );
                  })}
              </ul>
            </div>
          ))}
      </div>

      {report.recommendations.length > 0 && (
        <div className="card p-5 space-y-4">
          <div className="font-semibold">Recommendations</div>
          {report.recommendations.map((rec, i) => (
            <div key={`${rec.checkId}-${i}`} className="border-t border-line pt-4 first:border-0 first:pt-0">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="pill uppercase"
                  style={{
                    color: rec.priority === "high" ? "#f0554d" : rec.priority === "medium" ? "#f0b23a" : "#93a0b7",
                    borderColor: "currentColor",
                  }}
                >
                  {rec.priority}
                </span>
                <div className="font-medium">{rec.title}</div>
              </div>
              <div className="mt-2 grid gap-2 text-sm">
                <div>
                  <div className="text-xs uppercase tracking-wide text-sub">Issue</div>
                  <div className="text-sub">{rec.issue}</div>
                </div>
                <div>
                  <div className="text-xs uppercase tracking-wide text-sub">Why</div>
                  <div className="text-sub">{rec.why}</div>
                </div>
                <div>
                  <div className="text-xs uppercase tracking-wide text-sub">Fix</div>
                  <pre className="mt-1 whitespace-pre-wrap rounded-xl bg-bg border border-line p-3 text-xs font-mono">
                    {rec.fix}
                  </pre>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="card p-5">
        <div className="font-semibold mb-2">Next steps</div>
        <ul className="list-disc pl-5 space-y-1.5 text-sm text-sub">
          {report.nextSteps.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ul>
      </div>

      <div className="card p-5 space-y-3">
        <div className="font-semibold text-sm">Save this report (optional)</div>
        <p className="text-xs text-sub">Scanning is free and needs no email. This just emails you a copy and future updates.</p>
        <EmailCapture reportId={report.id} />
        <div className="pt-2">
          <Feedback reportId={report.id} />
        </div>
      </div>
    </div>
  );
}

function Metric({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="rounded-xl border border-line bg-panel2/50 px-3 py-2">
      <div className="text-[11px] uppercase tracking-wide text-sub">{label}</div>
      <div className="text-sm font-semibold capitalize" style={{ color }}>
        {value}
      </div>
    </div>
  );
}
