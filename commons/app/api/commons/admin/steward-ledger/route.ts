/**
 * GET  /api/commons/admin/steward-ledger is not needed: the ledger is public at
 *      /steward-ledger and GET /api/commons/steward-ledger.
 * POST /api/commons/admin/steward-ledger — the founding steward posts an act
 *      to the Steward Ledger (GOV-007 V.I–V.III).
 *
 * Body: {
 *   act:         "veto" | "partial_veto" | "suspension" | "suspension_end" | "delay" | "alteration" | "other",
 *   ground:      "K1"…"K8" | "law" | "terms" | "safety" | "budget",
 *   subject,     what was acted on, in a line
 *   reason,      the written reason
 *   proposal_id? required for a veto or partial veto
 *   ends_at?     required for a suspension; at most thirty days out
 * }
 *
 * A veto on any other ground is refused here, and would have no effect if it
 * were recorded (V.I). Entries are never edited or removed (K1).
 */
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { GROUNDS, ensureProposalsSchema, toDate } from "@/lib/proposals";
import { bad, currentState, isAdmin, sqlDate, str } from "@/lib/proposals-write";
import { writeInstitutionalEvent } from "@/lib/institutional-turso";

export const runtime = "nodejs";
export const maxDuration = 30;

const ACTS = ["veto", "partial_veto", "suspension", "suspension_end", "delay", "alteration", "other"];

export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!isAdmin(request)) return bad("Unauthorized.", 401);
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return bad("Invalid JSON"); }
  const act = str(body.act), ground = str(body.ground), subject = str(body.subject), reason = str(body.reason);
  const proposalId = str(body.proposal_id) || null, endsAt = str(body.ends_at) || null;
  if (!ACTS.includes(act)) return bad(`act must be one of: ${ACTS.join(", ")}.`);
  if (!(ground in GROUNDS)) return bad(`ground must be a keel clause or a named ground: ${Object.keys(GROUNDS).join(", ")}. Taste, merit and preference are not grounds (GOV-007 V.I).`);
  if (!subject || !reason) return bad("subject and a written reason are required.");

  if (act === "veto" || act === "partial_veto") {
    if (!proposalId) return bad("A veto names the proposal.");
    const cur = await currentState(proposalId);
    if (!cur) return bad(`${proposalId} not found`, 404);
    if (cur.state.phase !== "review") return bad(`A veto is made during the steward's fourteen days (${proposalId} is ${cur.state.phase}).`, 409);
  }
  if (act === "suspension") {
    if (!endsAt) return bad("A suspension states when it ends.");
    const days = (toDate(endsAt).getTime() - Date.now()) / 86_400_000;
    if (!(days > 0 && days <= 30)) return bad("A suspension lasts no more than thirty days (GOV-007 V.II).");
  }

  await ensureProposalsSchema();
  const db = getDb();
  const n = Number((await db.execute("SELECT COUNT(*) n FROM commons_steward_ledger")).rows[0].n);
  const id = `SL-${String(n + 1).padStart(4, "0")}`;
  await db.execute({
    sql: `INSERT INTO commons_steward_ledger (id, act, proposal_id, subject, ground, reason, ends_at, posted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [id, act, proposalId, subject, ground, reason, endsAt ? sqlDate(toDate(endsAt)) : null, sqlDate(new Date())],
  });
  await writeInstitutionalEvent({
    eventType: "STEWARD_LEDGER_ENTRY",
    agentId: "MNA-SA-0001",
    description: `The founding steward posted ${id} to the Steward Ledger: ${act.replace("_", " ")}, on ground ${ground}. ${subject}`,
    metadata: { ledger_id: id, act, ground, proposal_id: proposalId, reason },
  });
  return NextResponse.json({ id }, { status: 201 });
}
