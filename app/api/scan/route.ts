import { NextResponse } from "next/server";
import { z } from "zod";
import { accessGateEnabled, extractAccessToken, verifyAccessToken } from "@/lib/access/gate";
import { scanTarget } from "@/lib/scan/scan";
import { LIMITS, clientIp, rateLimit } from "@/lib/security/ratelimit";

export const runtime = "nodejs";
export const maxDuration = 30;

const bodySchema = z.object({
  target: z.string().min(1).max(2048),
});

export async function POST(req: Request) {
  const ip = clientIp(req);
  const rl = await rateLimit(`scan:${ip}`, LIMITS.scan.limit, LIMITS.scan.windowMs);
  if (!rl.ok) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Try again later." },
      { status: 429, headers: { "Retry-After": String(Math.ceil((rl.resetAt - Date.now()) / 1000)) } },
    );
  }

  if (accessGateEnabled()) {
    const auth = verifyAccessToken(extractAccessToken(req));
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error, code: "access_required" }, { status: 401 });
    }
  }

  try {
    const json = await req.json();
    const parsed = bodySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request", issues: parsed.error.flatten() }, { status: 400 });
    }
    const report = await scanTarget(parsed.data.target);
    return NextResponse.json({ report });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "Scan failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
