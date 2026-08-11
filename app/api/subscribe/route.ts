import { NextResponse } from "next/server";
import { z } from "zod";
import { saveLead } from "@/lib/access/gate";
import { LIMITS, clientIp, rateLimit } from "@/lib/security/ratelimit";

export const runtime = "nodejs";

const Schema = z.object({
  email: z.string().email().max(200),
  firstName: z.string().trim().max(80).optional(),
  reportId: z.string().max(64).optional(),
});

// Optional email capture for saved reports / update notifications.
// Scanning itself stays free and never requires this.
export async function POST(req: Request) {
  const ip = clientIp(req);
  const rl = await rateLimit(`subscribe:${ip}`, LIMITS.subscribe.limit, LIMITS.subscribe.windowMs);
  if (!rl.ok) return NextResponse.json({ error: "Too many requests. Try later." }, { status: 429 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "A valid email is required." }, { status: 400 });
  }

  try {
    await saveLead({
      firstName: parsed.data.firstName || "",
      lastName: "",
      email: parsed.data.email,
      company: "",
      companySize: "solo",
      newsletter: true,
      contributeTesting: false,
      source: "connectivity-scanner:subscribe",
    });
  } catch {
    // Non-fatal: subscription is best-effort.
  }
  return NextResponse.json({ ok: true });
}
