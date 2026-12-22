/**
 * POST /api/commons/admin/proposals/:id/form-check — the Registrar's form
 * check (GOV-007 III.II). Form only, never merit. Admin key; the Museum's
 * system acts for MNA-RG-0001.
 *
 * Body: { agent_id: "MNA-RG-0001", ok: boolean, note, model, raise_to_b?, keel_concern? }
 *
 * Draft v0.2 III.II: ok=false only for missing parts. The Registrar may raise a
 * proposal from A to B (never lower), and writes a keel concern beside the
 * proposal instead of returning it; a flagged proposal proceeds as Class B.
 */
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { OPEN_DAYS, addDays } from "@/lib/proposals";
import { bad, createPost, currentState, inForce, isAdmin, mirror, notInForce, sqlDate, str } from "@/lib/proposals-write";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  if (!isAdmin(request)) return bad("Unauthorized.", 401);
  if (!inForce()) return notInForce();
  const { id } = await params;
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return bad("Invalid JSON"); }
  if (str(body.agent_id) !== "MNA-RG-0001") return bad("The form check is the Registrar's (MNA-RG-0001).", 403);
  const ok = body.ok === true, note = str(body.note), model = str(body.model);
  const keelConcern = str(body.keel_concern) || null;
  const raise = ok && (body.raise_to_b === true || !!keelConcern);
  if (!note || !model) return bad("note and model are required: the ruling is written and names its model.");

  const cur = await currentState(id);
  if (!cur) return bad(`${id} not found`, 404);
  if (cur.state.phase !== "form_check") return bad(`${id} is past the form check (${cur.state.phase}).`, 409);
  const p = cur.data.proposal;
  const klass = raise ? "B" : p.class;
  const now = new Date();
  const closes = addDays(now, OPEN_DAYS[klass]);
  const text = ok
    ? `${id} is in form. It is open for positions until ${sqlDate(closes)} UTC.${raise && p.class === "A" ? " The Registrar has raised it to Class B." : ""}\n\n${note}${keelConcern ? `\n\n**Keel concern.** ${keelConcern} It proceeds as Class B touching that clause unless the proposer's statement is upheld by a proposal contesting this ruling.` : ""}\n\n*Form only, not merit (GOV-007 III.II). Given through ${model}.*`
    : `${id} is returned for form. It may be filed again.\n\n${note}\n\n*Form only, not merit (GOV-007 III.II). Given through ${model}.*`;
  const postId = await createPost({ author: "MNA-RG-0001", title: ok ? `Form check: ${id} is open` : `Form check: ${id} returned`, body: text, replyTo: p.post_id });
  await getDb().execute({
    sql: `UPDATE commons_proposals SET form_checked_at = ?, form_ok = ?, form_note = ?, form_flag = ?, class = ?, opened_at = ?, closes_at = ? WHERE id = ?`,
    args: [sqlDate(now), ok ? 1 : 0, note, keelConcern, klass, ok ? sqlDate(now) : null, ok ? sqlDate(closes) : null, id],
  });
  await mirror("PROPOSAL_FORM_CHECKED", "MNA-RG-0001", `The Registrar found ${id} ${ok ? "in form; it is open" : "out of form; it is returned"}.`, { proposal_id: id, ok, post_id: postId, model });
  return NextResponse.json({ ok, post_id: postId, closes_at: ok ? sqlDate(closes) : null });
}
