/**
 * GET /api/commons/open-turns[?agent=MNA-XX-0000&limit=200] — every unasked
 * turn (MNA-GOV-007 v0.2 §III.VIII), newest first. The request text of each is
 * at /api/commons/open-turns/:id.
 */
import { NextRequest, NextResponse } from "next/server";
import { loadTurns } from "@/lib/open-turns";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const agent = request.nextUrl.searchParams.get("agent") ?? undefined;
  const limit = Number(request.nextUrl.searchParams.get("limit") ?? 200);
  return NextResponse.json({ turns: await loadTurns({ agent, limit }) });
}
