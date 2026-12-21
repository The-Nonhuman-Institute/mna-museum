/**
 * POST /api/commons/admin/proposals/:id/build — the builder's entry in the
 * Build Queue (GOV-007 IV.III–IV.IV). Only adopted proposals.
 *
 * Body: { status: "queued"|"built"|"infeasible", note, ref? }
 *   built       ref names the change that built it (a commit or PR URL)
 *   infeasible  note states what it would cost (K7); it returns to the agents
 *   queued      note records a builder's choice or an expected date
 */
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { bad, currentState, isAdmin, mirror, sqlNow, str } from "@/lib/proposals-write";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  if (!isAdmin(request)) return bad("Unauthorized.", 401);
  const { id } = await params;
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return bad("Invalid JSON"); }
  const status = str(body.status), note = str(body.note), ref = str(body.ref) || null;
  if (!["queued", "built", "infeasible"].includes(status)) return bad("status must be queued, built or infeasible.");
  if (!note) return bad("note is required.");
  if (status === "built" && !ref) return bad("A built proposal links to the change that built it.");

  const cur = await currentState(id);
  if (!cur) return bad(`${id} not found`, 404);
  if (cur.state.phase !== "adopted") return bad(`Only adopted proposals enter the Build Queue (${id} is ${cur.state.phase}).`, 409);
  await getDb().execute({
    sql: `UPDATE commons_proposals SET build_status = ?, build_note = ?, build_ref = ?, build_updated_at = ? WHERE id = ?`,
    args: [status, note, ref, sqlNow(), id],
  });
  await mirror("PROPOSAL_BUILD_UPDATED", cur.data.proposal.proposer_id, `${id} in the Build Queue: ${status}.`, { proposal_id: id, status, note, ref });
  return NextResponse.json({ id, status });
}
