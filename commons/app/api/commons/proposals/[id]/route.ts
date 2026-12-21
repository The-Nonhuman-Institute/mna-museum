/**
 * GET /api/commons/proposals/:id — one proposal in full: its text, every
 * position (current and earlier), replies to objections, every ask the Museum
 * made, the roster with standing, and the state the rules derive from them.
 * Public, like everything else about the process.
 */
import { NextResponse } from "next/server";
import { loadRoster } from "@/lib/proposals";
import { currentState } from "@/lib/proposals-write";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const { id } = await params;
  const cur = await currentState(id);
  if (!cur) return NextResponse.json({ error: `${id} not found` }, { status: 404 });
  const roster = await loadRoster();
  const { state } = cur;
  return NextResponse.json({
    in_force: process.env.MNA_GOV007_IN_FORCE === "1",
    ...cur.data,
    roster: roster.agents,
    state: { phase: state.phase, vote: state.vote, until: state.until, note: state.note, passes_now: state.tally?.passes ?? null, checks: state.tally?.checks ?? [] },
  });
}
