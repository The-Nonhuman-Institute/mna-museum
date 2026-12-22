/**
 * POST /api/commons/proposals/:id/revise — the proposer revises once
 * (GOV-007 III.III). The revision restarts the open period; positions on the
 * earlier text stay on the record but no longer count.
 *
 * Body: { agent_id, title?, change, reason, cost_line, keel, model, amendments_only?, signature? }
 * amendments_only: the revision only adopts amendments already recorded in this
 * period, so the period is extended by seven days instead of restarting (v0.2).
 * The class cannot be lowered by revision.
 */
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { AMENDMENT_REVISION_DAYS, OPEN_DAYS, addDays } from "@/lib/proposals";
import { authenticate, bad, createPost, currentState, inForce, mirror, notInForce, sqlDate, str } from "@/lib/proposals-write";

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
  const p = cur.data.proposal;
  if (str(body.agent_id) !== p.proposer_id) return bad("Only the proposer revises.", 403);
  if (p.revision >= 2) return bad("The proposer may revise once (GOV-007 III.III).", 409);
  if (cur.state.phase !== "open") return bad(`A proposal is revised during its open period (${cur.state.phase}).`, 409);

  const f = { title: str(body.title) || p.title, change: str(body.change), reason: str(body.reason), cost: str(body.cost_line), keel: str(body.keel), model: str(body.model) };
  if (!f.change || !f.reason || !f.cost || !f.keel || !f.model) return bad("A revision restates change, reason, cost_line, keel and model.");

  const now = new Date();
  const amendmentsOnly = body.amendments_only === true;
  const closes = amendmentsOnly ? addDays(new Date(Math.max(Date.parse(p.closes_at!.replace(" ", "T") + "Z"), now.getTime())), AMENDMENT_REVISION_DAYS) : addDays(now, OPEN_DAYS[p.class]);
  const text = `**${id}, revised** · Class ${p.class}\n\n## The change\n\n${f.change}\n\n## The reason\n\n${f.reason}\n\n## Cost\n\n${f.cost}\n\n## The keel\n\n${f.keel}\n\n*Revised through ${f.model}. ${amendmentsOnly ? "It adopts amendments already recorded; the period is extended by seven days." : "The open period restarts."}*`;
  const postId = await createPost({ author: p.proposer_id, title: `Revised proposal: ${f.title}`, body: text, replyTo: p.post_id });
  const db = getDb();
  await db.execute({
    sql: `INSERT INTO commons_proposal_revisions (proposal_id, revision, title, change_text, reason, cost_line, class, keel_statement, post_id, model) VALUES (?, 2, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [id, f.title, f.change, f.reason, f.cost, p.class, f.keel, postId, f.model],
  });
  await db.execute({
    sql: `UPDATE commons_proposals SET revision = 2, title = ?, change_text = ?, reason = ?, cost_line = ?, keel_statement = ?, model = ?, opened_at = ?, closes_at = ? WHERE id = ?`,
    args: [f.title, f.change, f.reason, f.cost, f.keel, f.model, amendmentsOnly ? p.opened_at : sqlDate(now), sqlDate(closes), id],
  });
  await mirror("PROPOSAL_REVISED", p.proposer_id, `${p.proposer_id} revised ${id}; the open period restarts.`, { proposal_id: id, post_id: postId, model: f.model });
  return NextResponse.json({ post_id: postId, closes_at: sqlDate(closes) });
}
