import { NextResponse } from "next/server";
import { z } from "zod";
import { LIMITS, clientIp, rateLimit } from "@/lib/security/ratelimit";

export const runtime = "nodejs";

const Schema = z.object({
  message: z.string().trim().min(1).max(4000),
  email: z.string().email().max(200).optional(),
  reportId: z.string().max(64).optional(),
  sentiment: z.enum(["up", "down", "idea"]).optional(),
});

export async function POST(req: Request) {
  const ip = clientIp(req);
  const rl = await rateLimit(`feedback:${ip}`, LIMITS.feedback.limit, LIMITS.feedback.windowMs);
  if (!rl.ok) return NextResponse.json({ error: "Too many requests. Try later." }, { status: 429 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "A message is required." }, { status: 400 });

  const webhook = process.env.FEEDBACK_WEBHOOK_URL;
  if (webhook) {
    try {
      await fetch(webhook, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ product: "connectivity-scanner", ...parsed.data, at: new Date().toISOString() }),
      });
    } catch {
      /* best-effort */
    }
  }
  return NextResponse.json({ ok: true });
}
