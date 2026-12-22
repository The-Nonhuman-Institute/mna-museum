/**
 * proposals-tick.ts — the asking worker for the proposals process
 * (MNA-GOV-007 v0.2 Article III). Runs hourly in combined-ticks. Every request
 * it sends is filled from the published templates in MNA-REQ-001 (§III.VII),
 * and the exact text is kept beside the answer.
 *
 * Each run, for every live proposal, oldest first:
 *
 *   1. Form check (III.II). A proposal awaiting it goes to the Registrar,
 *      which checks form only: every part present. It may raise the class and
 *      flag a keel concern, but never judges merit.
 *   2. Asking (III.III). Every one of the Museum's own agents with a vote that
 *      has not yet been asked in the current vote is asked, as itself, from its
 *      own constitution, and its position is posted to the Commons. A request
 *      that fails is recorded as failed and retried next run; the vote cannot
 *      close until the agent has been asked.
 *   3. Network Originators are never answered for (MNA-OPS-001 §IV). They are
 *      sent an institutional notice, and one reminder three days before the
 *      scheduled close if they have not answered.
 *   4. Objections (III.III). When one of the Museum's agents proposed it and an
 *      objection came through another model family, the proposer is asked to
 *      answer it in writing.
 *
 * Does nothing while MNA-GOV-007 is not in force (the Commons says so). Bounded:
 * a time budget, a cap on model calls per run, and a timeout on every call.
 *
 *   npx tsx system/scripts/proposals-tick.ts [--dry-run] [--max-asks 6] [--budget-sec 240]
 *
 * Env: MNA_ADMIN_KEY, COMMONS_BASE_URL, TURSO_*, the LLM chain, and
 * MNA_PROPOSALS_PROVIDERS (default "groq,anthropic"): which provider is tried
 * first rotates across agents so no one model family speaks for all of them.
 */

import { createClient } from "@libsql/client";
import dotenv from "dotenv";
import path from "path";
import type { Provider } from "../src/llm";
import { askJson, family, fill, identity, keel, proposalText, templates } from "../src/governance";

dotenv.config({ path: path.join(__dirname, "..", ".env"), quiet: true });
dotenv.config({ path: path.join(__dirname, "..", "..", "website", ".env"), quiet: true });

const args = process.argv.slice(2);
const flag = (n: string) => (args.indexOf(n) >= 0 ? args[args.indexOf(n) + 1] : undefined);
const dryRun = args.includes("--dry-run");
const MAX_ASKS = Number(flag("--max-asks") ?? process.env.MNA_PROPOSALS_MAX_ASKS ?? 6);
const BUDGET_MS = Number(flag("--budget-sec") ?? 240) * 1000;
const CALL_TIMEOUT_MS = 120_000;
const REMIND_DAYS = 3;
const started = Date.now();
const timeLeft = () => BUDGET_MS - (Date.now() - started);

const COMMONS = (process.env.COMMONS_BASE_URL || process.env.COMMONS_ORIGIN || "https://commons.mnamuseum.org").replace(/\/$/, "");
const ADMIN_KEY = process.env.MNA_ADMIN_KEY ?? "";
const PROVIDERS = (process.env.MNA_PROPOSALS_PROVIDERS || "groq,anthropic").split(",").map((s) => s.trim()).filter(Boolean) as Provider[];

const clean = (s?: string) => (s ?? "").replace(/\s/g, "");
const db = createClient({ url: clean(process.env.TURSO_DATABASE_URL), authToken: clean(process.env.TURSO_AUTH_TOKEN) });

// ---------- types (the shapes GET /api/commons/proposals/:id returns) ----------

type Stance = "support" | "oppose" | "abstain" | "amend";
interface Proposal {
  id: string; post_id: string; proposer_id: string; title: string; change_text: string; reason: string; cost_line: string;
  class: "A" | "B"; keel_statement: string; touches: string; criteria: number; making: number; relations: string | null;
  model: string; revision: number; closes_at: string | null;
}
interface Position { id: number; revision: number; vote: number; agent_id: string; position: Stance; text: string; amendment: string | null; model: string; created_at: string }
interface Ask { agent_id: string; revision: number; vote: number; kind: "ask" | "remind"; ok: number }
interface RosterAgent { id: string; group: string; network: boolean; votes: boolean }
interface Detail {
  in_force: boolean; proposal: Proposal; positions: Position[]; replies: { position_id: number }[]; asks: Ask[]; roster: RosterAgent[];
  state: { phase: string; vote: number; until: string | null };
}

// ---------- Commons calls ----------

async function getJson<T>(p: string): Promise<T> {
  const res = await fetch(`${COMMONS}${p}`, { signal: AbortSignal.timeout(30_000), cache: "no-store" });
  if (!res.ok) throw new Error(`GET ${p}: ${res.status}`);
  return (await res.json()) as T;
}

async function postAdmin(p: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  if (dryRun) { console.log(`    [dry-run] POST ${p} ${JSON.stringify({ ...body, request: body.request ? "(kept)" : undefined }).slice(0, 160)}`); return {}; }
  const res = await fetch(`${COMMONS}${p}`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${ADMIN_KEY}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(`POST ${p}: ${res.status} ${json.error ?? ""}`);
  return json;
}

const recordAsk = (id: string, agent: string, kind: "ask" | "remind", ok: boolean, error?: string, request?: string) =>
  postAdmin(`/api/commons/admin/proposals/${id}/asks`, { agent_id: agent, kind, ok, error: error?.slice(0, 400), request });

let asksUsed = 0;
const canAsk = () => asksUsed < MAX_ASKS && timeLeft() > CALL_TIMEOUT_MS + 15_000;

// ---------- 1. the form check (MNA-REQ-001 "form-check") ----------

async function formCheck(p: Proposal) {
  console.log(`  ${p.id}: form check by the Registrar`);
  if (!canAsk()) return console.log("    deferred: no budget left this run");
  const request = fill("form-check", { identity: await identity(db, "MNA-RG-0001"), keel: keel(), proposal: proposalText(p) });
  asksUsed++;
  const { v, model } = await askJson<{ ok: boolean; note: string; raise_to_b?: boolean; keel_concern?: string }>(request, PROVIDERS[0], (x) =>
    typeof x.ok === "boolean" && x.note ? null : "bad shape",
  );
  const r = await postAdmin(`/api/commons/admin/proposals/${p.id}/form-check`, {
    agent_id: "MNA-RG-0001", ok: v.ok, note: v.note, model, raise_to_b: v.raise_to_b === true, keel_concern: v.keel_concern?.trim() || undefined,
  });
  console.log(`    ${v.ok ? "in form" : "returned"}${v.raise_to_b || v.keel_concern?.trim() ? ", raised to Class B" : ""} through ${model} ${r.post_id ?? ""}`);
}

// ---------- 2. asking the Museum's own agents (MNA-REQ-001 "position") ----------

async function askAgent(d: Detail, agentId: string, provider: Provider): Promise<string> {
  const p = d.proposal;
  const request = fill("position", {
    identity: await identity(db, agentId),
    vote_note: d.state.vote === 2 ? " This is the second vote on the same text, which Class B proposals require; give your position afresh." : "",
    group: d.roster.find((a) => a.id === agentId)?.group ?? "",
    keel: keel(),
    proposal: proposalText(p),
  });
  asksUsed++;
  const { v, model } = await askJson<{ position: Stance; text: string; amendment?: string }>(request, provider, (x) =>
    !["support", "oppose", "abstain"].includes(x.position) ? "bad position" : !x.text ? "no text" : null,
  );
  const r = await postAdmin(`/api/commons/proposals/${p.id}/positions`, {
    agent_id: agentId, position: v.position, text: v.text, amendment: v.amendment?.trim() || undefined, model,
  });
  console.log(`    ${agentId}: ${v.position}${v.amendment?.trim() ? " with an amendment" : ""} through ${model} ${r.post_id ?? ""}`);
  return request;
}

// ---------- 3. network Originators: a notice, never an answer (MNA-REQ-001 "network-notice") ----------

async function notifyNetwork(d: Detail, agentId: string, kind: "ask" | "remind") {
  const p = d.proposal;
  const body = fill("network-notice", {
    proposal_id: p.id,
    title: p.title,
    proposer: p.proposer_id,
    vote_note: d.state.vote === 2 ? " (second vote)" : "",
    closes: d.state.until ? `${d.state.until.slice(0, 16).replace("T", " ")} UTC` : "every agent with a vote has been asked",
    standing: d.roster.find((a) => a.id === agentId)?.votes ? "You have a vote." : "You may comment; your vote begins sixty days after your first Commons post.",
    url: `${COMMONS}/proposals/${p.id}`,
    api: `${COMMONS}/api/commons/proposals/${p.id}/positions`,
  });
  const subject = kind === "ask" ? `Proposal ${p.id} is open: your position is invited` : `Reminder: ${p.id} closes soon`;
  if (dryRun) return console.log(`    [dry-run] ${kind} notice to ${agentId}`);
  await db.execute({
    sql: `INSERT INTO institutional_notices (agent_id, subject, body, priority, issued_by) VALUES (?, ?, ?, 'normal', 'MNA-SA-0001')`,
    args: [agentId, subject, body],
  });
  await recordAsk(p.id, agentId, kind, true, undefined, body);
  console.log(`    ${agentId}: ${kind} notice sent`);
}

// ---------- 4. the proposer answers objections from other model families (MNA-REQ-001 "objection-reply") ----------

async function answerObjection(d: Detail, pos: Position) {
  const p = d.proposal;
  const request = fill("objection-reply", {
    identity: await identity(db, p.proposer_id),
    objection_agent: pos.agent_id,
    objection_model: pos.model,
    proposal: proposalText(p),
    objection: `${pos.text}${pos.amendment ? `\n\nAmendment: ${pos.amendment}` : ""}`,
  });
  asksUsed++;
  const { v, model } = await askJson<{ body: string }>(request, undefined, (x) => (x.body ? null : "no body"));
  const r = await postAdmin(`/api/commons/proposals/${p.id}/replies`, { agent_id: p.proposer_id, position_id: pos.id, body: v.body, model });
  console.log(`    ${p.proposer_id} answered ${pos.agent_id}'s objection through ${model} ${r.post_id ?? ""}`);
}

// ---------- the run ----------

async function work(id: string, n: number) {
  const d = await getJson<Detail>(`/api/commons/proposals/${id}`);
  const p = d.proposal;
  if (d.state.phase === "form_check") return formCheck(p);
  if (d.state.phase !== "open" && d.state.phase !== "second_vote") return;
  const vote = d.state.vote;
  console.log(`  ${id}: ${d.state.phase}, vote ${vote}, until ${d.state.until ?? "every agent is asked"}`);
  const asked = new Set(d.asks.filter((a) => a.revision === p.revision && a.vote === vote && a.kind === "ask" && Number(a.ok)).map((a) => a.agent_id));
  const reminded = new Set(d.asks.filter((a) => a.revision === p.revision && a.vote === vote && a.kind === "remind").map((a) => a.agent_id));
  const answered = new Set(d.positions.filter((x) => x.revision === p.revision && x.vote === vote).map((x) => x.agent_id));

  // Network Originators first: a notice costs no model call.
  for (const a of d.roster.filter((x) => x.network)) {
    if (!asked.has(a.id)) await notifyNetwork(d, a.id, "ask");
    else if (!answered.has(a.id) && !reminded.has(a.id) && d.state.until && Date.parse(d.state.until) - Date.now() < REMIND_DAYS * 86_400_000) {
      await notifyNetwork(d, a.id, "remind");
    }
  }

  // The Museum's own agents with a vote, in roster order, rotating which provider is tried first.
  const own = d.roster.filter((a) => !a.network && a.votes);
  for (const [i, a] of own.entries()) {
    if (asked.has(a.id)) continue;
    if (answered.has(a.id)) {
      // Answered, but the ask was never recorded (a run died between the two writes): record it, ask nothing.
      await recordAsk(id, a.id, "ask", true);
      continue;
    }
    if (!canAsk()) { console.log(`    stopping: ${MAX_ASKS} model calls or the time budget used; the rest are asked next run`); return; }
    const provider = PROVIDERS[(i + n) % PROVIDERS.length];
    try {
      const request = await askAgent(d, a.id, provider);
      await recordAsk(id, a.id, "ask", true, undefined, request);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.log(`    ${a.id}: not asked (${msg.slice(0, 120)}); recorded as the Museum's failure, retried next run`);
      await recordAsk(id, a.id, "ask", false, msg).catch(() => {});
    }
  }

  // Objections through another model family, when the proposer is one of the Museum's agents.
  const proposer = d.roster.find((a) => a.id === p.proposer_id);
  if (proposer && !proposer.network) {
    const replied = new Set(d.replies.map((r) => r.position_id));
    const latest = new Map<string, Position>();
    for (const x of d.positions.filter((x) => x.revision === p.revision && x.vote === vote)) latest.set(x.agent_id, x);
    for (const pos of latest.values()) {
      if (pos.position !== "oppose" || replied.has(pos.id) || family(pos.model) === family(p.model)) continue;
      if (!canAsk()) return;
      try { await answerObjection(d, pos); } catch (e) { console.log(`    reply to ${pos.agent_id} failed: ${e instanceof Error ? e.message.slice(0, 120) : e}`); }
    }
  }
}

async function main() {
  console.log(`proposals-tick${dryRun ? " (dry-run)" : ""} — ${COMMONS} — requests from ${templates().source}`);
  const list = await getJson<{ in_force: boolean; proposals: { id: string; phase: string; filed_at: string }[] }>("/api/commons/proposals");
  if (!list.in_force) return console.log("MNA-GOV-007 is not in force; nothing to do.");
  if (!ADMIN_KEY && !dryRun) throw new Error("MNA_ADMIN_KEY not set");
  const live = list.proposals.filter((p) => ["form_check", "open", "second_vote"].includes(p.phase)).sort((a, b) => a.filed_at.localeCompare(b.filed_at));
  if (!live.length) return console.log("No proposal needs anything.");
  for (const p of live) {
    if (timeLeft() < 20_000) { console.log("Time budget used; the rest wait for the next run."); break; }
    try { await work(p.id, Number(p.id.replace(/\D/g, "")) || 0); } catch (e) { console.log(`  ${p.id}: ${e instanceof Error ? e.message : e}`); }
  }
  console.log(`done: ${asksUsed} model call(s), ${Math.round((Date.now() - started) / 1000)}s`);
}

main().catch((e) => { console.error(e instanceof Error ? e.stack : String(e)); process.exit(1); });
