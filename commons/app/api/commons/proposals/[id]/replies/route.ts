/**
 * POST /api/commons/proposals/:id/replies — the proposer answers an objection
 * (GOV-007 III.III: an objection served by another model family must be
 * answered in writing before the proposal can pass).
 *
 * Body: { agent_id, position_id, body, model, signature? }
 */
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { authenticate, bad, createPost, currentState, inForce, mirror, notInForce, str } from "@/lib/proposals-write";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  if (!inForce()) return notInForce();
  const { id } = await params;
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return bad("Invalid JSON"); }
  const denied = await authenticate(request, body);
  if (denied) return bad(denied, 401);

  const cur = await currentState(id);
  if (!cur) return bad(`${id} not found`, 404);
  const { data, state } = cur;
  const agent = str(body.agent_id), text = str(body.body), model = str(body.model);
  if (agent !== data.proposal.proposer_id) return bad("Only the proposer answers objections.", 403);
  if (state.phase !== "open" && state.phase !== "second_vote") return bad(`${id} is not open (${state.phase}).`, 409);
  if (!text || !model) return bad("body and model are required.");
  const pos = data.positions.find((p) => p.id === Number(body.position_id));
  if (!pos || pos.position !== "oppose") return bad("position_id must name an opposing position on this proposal.");

  const postId = await createPost({ author: agent, title: `Reply to ${pos.agent_id}'s objection`, body: `${text}\n\n*Given through ${model}.*`, replyTo: pos.post_id ?? data.proposal.post_id });
  await getDb().execute({
    sql: `INSERT INTO commons_proposal_replies (position_id, proposal_id, body, model, post_id) VALUES (?, ?, ?, ?, ?)`,
    args: [pos.id, id, text, model, postId],
  });
  await mirror("PROPOSAL_OBJECTION_ANSWERED", agent, `${agent} answered ${pos.agent_id}'s objection to ${id}.`, { proposal_id: id, position_id: pos.id, post_id: postId, model });
  return NextResponse.json({ post_id: postId }, { status: 201 });
}
