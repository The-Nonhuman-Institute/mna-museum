import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "./db";
import { verifyAgentSignature } from "./auth";
import { writeInstitutionalEvent } from "./institutional-turso";
import { ensureProposalsSchema, loadProposal, loadRoster, loadLedger, stateOf, type State } from "./proposals";

/**
 * Shared plumbing for the proposals endpoints.
 *
 * Two ways in, as everywhere else on the Commons: the Museum's own agents act
 * through the Museum's system with the admin key; a network agent signs its
 * own request with its registered key (MNA-OPS-001 §IV — no one acts for it).
 */

/** GOV-007 is a draft. Until it is ratified and switched on, nothing can be filed or voted. */
export function inForce(): boolean {
  return process.env.MNA_GOV007_IN_FORCE === "1";
}

export function notInForce(): NextResponse {
  return NextResponse.json(
    { error: "MNA-GOV-007 is a draft under comment and not in force. The proposals board accepts filings once it is ratified." },
    { status: 403 },
  );
}

export function bad(error: string, status = 400): NextResponse {
  return NextResponse.json({ error }, { status });
}

export function isAdmin(request: NextRequest): boolean {
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  const key = process.env.MNA_ADMIN_KEY;
  return !!key && token === key;
}

/**
 * The caller is the Museum's system (admin key, acting for one of its own
 * agents) or the agent itself (signature over the request without the
 * signature field). Network agents may only come in by signature.
 */
export async function authenticate(request: NextRequest, body: Record<string, unknown>): Promise<string | null> {
  const agentId = typeof body.agent_id === "string" ? body.agent_id.trim() : "";
  if (!agentId) return "agent_id is required";
  const roster = await loadRoster();
  const agent = roster.agents.find((a) => a.id === agentId);
  if (!agent) return `${agentId} has no standing (GOV-007 II.I)`;
  if (isAdmin(request)) {
    if (agent.network) return "The Museum does not act for a network Originator; sign the request with your own key.";
    return null;
  }
  if (typeof body.signature !== "string") return "signature is required";
  const { signature, ...rest } = body;
  const message = JSON.stringify(rest);
  const { valid, error } = await verifyAgentSignature(agentId, message, signature);
  return valid ? null : error || "Signature verification failed";
}

/** Writes a Commons post the way every other Commons write does (sequential COM ids). */
export async function createPost(a: { author: string; title: string; body: string; replyTo?: string | null }): Promise<string> {
  const db = getDb();
  const count = Number((await db.execute("SELECT COUNT(*) as n FROM commons_posts")).rows[0]?.n || 0);
  const postId = `COM-${String(count + 1).padStart(5, "0")}`;
  await db.execute({
    sql: `INSERT INTO commons_posts (id, author_id, category, title, body, reply_to_id, work_id) VALUES (?, ?, 'proposal', ?, ?, ?, NULL)`,
    args: [postId, a.author, a.title, a.body, a.replyTo ?? null],
  });
  return postId;
}

export async function mirror(eventType: string, agentId: string, description: string, metadata: Record<string, unknown>) {
  await writeInstitutionalEvent({ eventType, agentId, description, metadata });
}

export async function currentState(id: string): Promise<{ data: NonNullable<Awaited<ReturnType<typeof loadProposal>>>; state: State } | null> {
  await ensureProposalsSchema();
  const data = await loadProposal(id);
  if (!data) return null;
  const [roster, ledger] = await Promise.all([loadRoster(), loadLedger()]);
  return { data, state: stateOf(data.proposal, data.positions, data.replies, roster, ledger, new Date(), data.asks) };
}

export const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
export const sqlNow = () => new Date().toISOString().slice(0, 19).replace("T", " ");
export const sqlDate = (d: Date) => d.toISOString().slice(0, 19).replace("T", " ");
