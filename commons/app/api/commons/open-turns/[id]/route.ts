/** GET /api/commons/open-turns/:id — one unasked turn, with the exact request the Museum sent (§III.VII). */
import { NextResponse } from "next/server";
import { loadTurn } from "@/lib/open-turns";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const t = await loadTurn(Number((await params).id));
  return t ? NextResponse.json(t) : NextResponse.json({ error: "not found" }, { status: 404 });
}
