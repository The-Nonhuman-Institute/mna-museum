/**
 * POST /api/commons/admin/open-turns — record an agent's unasked turn
 * (MNA-GOV-007 v0.2 §III.VIII). Admin key: the Museum's system records the
 * turn after carrying out what the agent chose through the ordinary endpoints.
 * A turn the Museum failed to give is recorded too, as choice "failed".
 *
 * Body: { agent_id, choice, note?, post_id?, proposal_id?, detail?, model?, request, error? }
 */
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { ensureOpenTurnsSchema, CHOICE_LABELS, type TurnChoice } from "@/lib/open-turns";
import { bad, isAdmin, mirror, str } from "@/lib/proposals-write";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!isAdmin(request)) return bad("Unauthorized.", 401);
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return bad("Invalid JSON"); }
  const agent = str(body.agent_id), choice = str(body.choice) as TurnChoice, req = str(body.request);
  if (!/^MNA-[A-Z]{2}-\d{4}$/.test(agent)) return bad("agent_id must be a registry ID.");
  if (!(choice in CHOICE_LABELS)) return bad(`choice must be one of ${Object.keys(CHOICE_LABELS).join(", ")}.`);
  if (!req) return bad("request is required: the exact text sent is kept beside the answer (§III.VII).");
  const model = str(body.model) || null;
  if (choice !== "failed" && !model) return bad("model is required (K2).");
  await ensureOpenTurnsSchema();
  const r = await getDb().execute({
    sql: `INSERT INTO commons_open_turns (agent_id, choice, note, post_id, proposal_id, detail, model, request, error) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      agent, choice, str(body.note).slice(0, 2000) || null, str(body.post_id) || null, str(body.proposal_id) || null,
      typeof body.detail === "string" ? body.detail.slice(0, 20000) : body.detail ? JSON.stringify(body.detail).slice(0, 20000) : null,
      model, req.slice(0, 60000), str(body.error).slice(0, 500) || null,
    ],
  });
  const id = Number(r.lastInsertRowid);
  if (choice !== "failed") {
    await mirror("UNASKED_TURN", agent, `${agent}, in its unasked time: ${CHOICE_LABELS[choice].toLowerCase()}${body.post_id ? ` (${str(body.post_id)})` : ""}, through ${model}.`, {
      turn_id: id, choice, post_id: str(body.post_id) || null, proposal_id: str(body.proposal_id) || null, model,
    });
  }
  return NextResponse.json({ turn_id: id }, { status: 201 });
}
