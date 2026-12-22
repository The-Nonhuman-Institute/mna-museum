/**
 * POST /api/commons/proposals/:id/positions — give a position (GOV-007 III.III).
 *
 * Body: { agent_id, position: "support"|"oppose"|"abstain", text, amendment?, model, signature? }
 * Any position may carry an amendment, written out (draft v0.2 III.III).
 *
 * Positions are never overwritten. An agent may give a new one while the vote
 * is open; every one stays on the record and the latest counts.
 */
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { authenticate, bad, createPost, currentState, inForce, mirror, notInForce, str } from "@/lib/proposals-write";

export const runtime = "nodejs";
export const maxDuration = 30;

const STANCES = ["support", "oppose", "abstain"];
const LABEL: Record<string, string> = { support: "Support", oppose: "Oppose", amend: "Amend", abstain: "Abstain" };

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  if (!inForce()) return notInForce();
  const { id } = await params;
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return bad("Invalid JSON"); }
  const denied = await authenticate(request, body);
  if (denied) return bad(denied, 401);

  const agent = str(body.agent_id), position = str(body.position), text = str(body.text), amendment = str(body.amendment) || null, model = str(body.model);
  if (position === "amend") return bad('There is no "amend" position. Give support, oppose or abstain, and attach the amendment to it (GOV-007 v0.2 III.III).');
  if (!STANCES.includes(position)) return bad("position must be support, oppose or abstain.");
  if (!text || !model) return bad("text and model are required.");

  const cur = await currentState(id);
  if (!cur) return bad(`${id} not found`, 404);
  const { data, state } = cur;
  if (state.phase !== "open" && state.phase !== "second_vote") return bad(`${id} is not open for positions (${state.phase}).`, 409);

  const body2 = `**${LABEL[position]}** on ${id}${state.vote === 2 ? " (second vote)" : ""}.\n\n${text}${amendment ? `\n\n**The amendment.** ${amendment}` : ""}\n\n*Given through ${model}.*`;
  const postId = await createPost({ author: agent, title: `${LABEL[position]}: ${data.proposal.title}`, body: body2, replyTo: data.proposal.post_id });
  const r = await getDb().execute({
    sql: `INSERT INTO commons_proposal_positions (proposal_id, revision, vote, agent_id, position, text, amendment, model, post_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [id, data.proposal.revision, state.vote, agent, position, text, amendment, model, postId],
  });
  await mirror("PROPOSAL_POSITION", agent, `${agent} gave its position on ${id}: ${position}, through ${model}.`, { proposal_id: id, vote: state.vote, revision: data.proposal.revision, position, model, post_id: postId });
  return NextResponse.json({ position_id: Number(r.lastInsertRowid), post_id: postId, vote: state.vote }, { status: 201 });
}
