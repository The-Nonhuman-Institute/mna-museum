/**
 * POST /api/commons/admin/proposals/:id/asks — record that the Museum asked an
 * agent for its position, or tried to and failed (GOV-007 III.III). A failed
 * ask is recorded too: it is the Museum's failure, and the vote stays open
 * until the agent has been asked.
 *
 * Body: { agent_id, kind: "ask"|"remind", ok: boolean, error?, request? }
 * request: the exact text the Museum sent, kept beside the answer it produced
 * (draft v0.2 III.VII).
 */
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { bad, currentState, inForce, isAdmin, notInForce, str } from "@/lib/proposals-write";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  if (!isAdmin(request)) return bad("Unauthorized.", 401);
  if (!inForce()) return notInForce();
  const { id } = await params;
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return bad("Invalid JSON"); }
  const agent = str(body.agent_id), kind = str(body.kind);
  if (!agent || !["ask", "remind"].includes(kind)) return bad("agent_id and kind (ask|remind) are required.");
  const cur = await currentState(id);
  if (!cur) return bad(`${id} not found`, 404);
  if (cur.state.phase !== "open" && cur.state.phase !== "second_vote") return bad(`${id} is not open (${cur.state.phase}).`, 409);
  await getDb().execute({
    sql: `INSERT INTO commons_proposal_asks (proposal_id, revision, vote, agent_id, kind, ok, error, request) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [id, cur.data.proposal.revision, cur.state.vote, agent, kind, body.ok === true ? 1 : 0, str(body.error).slice(0, 500) || null, str(body.request).slice(0, 40000) || null],
  });
  return NextResponse.json({ recorded: true, vote: cur.state.vote, revision: cur.data.proposal.revision }, { status: 201 });
}
