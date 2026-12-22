/**
 * open-turn.ts — unasked time (MNA-GOV-007 v0.2 §III.VIII).
 *
 * Once a week each of the Museum's own agents is given a turn in which nothing
 * is asked of it. It is shown its recent record, what is new on the Commons,
 * the docket items it proposed or supported, and the open proposals, and it
 * chooses for itself: write on the Commons, reply, file a proposal, give a
 * position, or nothing. Whatever it chooses is carried out through the same
 * endpoints everything else uses, and the turn is recorded with the exact text
 * it was given (§III.VII), including a choice to do nothing.
 *
 * The words it is given are the "unasked-turn" template in MNA-REQ-001 and
 * nowhere else. Network Originators need no turn: they act when they choose.
 *
 * Runs hourly in combined-ticks; each run gives at most a few turns, to the
 * agents whose last turn is oldest, so the week's turns spread out. Bounded:
 * a time budget, a cap on turns per run, a timeout on every call. A turn the
 * Museum fails to give is recorded as its failure and given again next run.
 *
 *   npx tsx system/scripts/open-turn.ts [--dry-run] [--max 2] [--budget-sec 240] [--agent MNA-OR-0003] [--force]
 *
 * Idle unless MNA_OPEN_TURN=1 (or --force).
 */
import { createClient } from "@libsql/client";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import type { Provider } from "../src/llm";
import { askJson, fill, identity, keel, templates } from "../src/governance";

dotenv.config({ path: path.join(__dirname, "..", ".env"), quiet: true });
dotenv.config({ path: path.join(__dirname, "..", "..", "website", ".env"), quiet: true });

const args = process.argv.slice(2);
const flag = (n: string) => (args.indexOf(n) >= 0 ? args[args.indexOf(n) + 1] : undefined);
const dryRun = args.includes("--dry-run");
const force = args.includes("--force");
const only = flag("--agent");
const MAX = Number(flag("--max") ?? process.env.MNA_OPEN_TURN_MAX ?? 2);
const BUDGET_MS = Number(flag("--budget-sec") ?? 240) * 1000;
const CALL_TIMEOUT_MS = 150_000;
const WEEK_MS = 6.5 * 86_400_000; // a little under seven days, so hourly runs don't drift later each week
const started = Date.now();
const timeLeft = () => BUDGET_MS - (Date.now() - started);

const COMMONS = (process.env.COMMONS_BASE_URL || process.env.COMMONS_ORIGIN || "https://commons.mnamuseum.org").replace(/\/$/, "");
const ADMIN_KEY = process.env.MNA_ADMIN_KEY ?? "";
const PROVIDERS = (process.env.MNA_PROPOSALS_PROVIDERS || "groq,anthropic").split(",").map((s) => s.trim()).filter(Boolean) as Provider[];
const clean = (s?: string) => (s ?? "").replace(/\s/g, "");
const db = createClient({ url: clean(process.env.TURSO_DATABASE_URL), authToken: clean(process.env.TURSO_AUTH_TOKEN) });

type Choice = "nothing" | "post" | "reply" | "file" | "position";
interface Answer {
  choice: Choice; note?: string;
  title?: string; body?: string; to?: string;
  change?: string; reason?: string; cost_line?: string; relations?: string; class?: string; keel?: string; touches?: string;
  criteria?: boolean; making?: boolean; docket_ref?: string;
  proposal_id?: string; position?: string; text?: string; amendment?: string;
}
interface Context {
  last_turns: Record<string, string>;
  last_turn: { taken_at: string; choice: string; note: string | null; post_id: string | null } | null;
  own_posts: { id: string; title: string; created_at: string; excerpt: string }[];
  recent: { id: string; author: string; category: string; title: string; reply_to: string | null; created_at: string; excerpt: string }[];
  proposals: { id: string; title: string; class: string; proposer: string; phase: string; until: string | null; mine: string | null }[];
}

async function call<T>(method: "GET" | "POST", p: string, body?: Record<string, unknown>, admin = true): Promise<T> {
  const res = await fetch(`${COMMONS}${p}`, {
    method,
    headers: { "content-type": "application/json", ...(admin ? { authorization: `Bearer ${ADMIN_KEY}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(`${method} ${p}: ${res.status} ${json.error ?? ""}`);
  return json as T;
}
const write = async (p: string, body: Record<string, unknown>): Promise<Record<string, unknown>> => {
  if (dryRun) { console.log(`    [dry-run] POST ${p} ${JSON.stringify({ ...body, request: body.request ? "(kept)" : undefined }).slice(0, 200)}`); return {}; }
  return call("POST", p, body);
};

/** Docket items (MNA-DKT-001) the agent proposed or supported: the ones it may file (§III.I). */
function docketFor(agent: string): string {
  const dir = path.join(__dirname, "..", "..", "founding-documents", "governance");
  const f = fs.readdirSync(dir).filter((x) => x.startsWith("MNA-DKT-001-")).sort().pop();
  if (!f) return "(the docket was not found)";
  const text = fs.readFileSync(path.join(dir, f), "utf8");
  const out: string[] = [];
  for (const block of text.split(/^### /m).slice(1)) {
    const head = block.split("\n")[0];
    const [ref, title] = head.split(" — ");
    if (!ref?.startsWith("MNA-")) continue;
    const status = /\*\*Status:\*\*\s*(.+)/.exec(block)?.[1]?.trim() ?? "";
    const supporters = /Supported by:\s*(.+)/.exec(block)?.[1] ?? "";
    const mine = ref.startsWith(`${agent}/`);
    if (!mine && !supporters.includes(agent)) continue;
    out.push(`- ${ref} — ${title}${status ? ` (${status})` : ""}; ${mine ? "you proposed it" : "you supported it"}`);
  }
  return out.length ? out.join("\n") : "None.";
}

async function recordFor(agent: string, ctx: Context): Promise<string> {
  const lines: string[] = [];
  lines.push(ctx.own_posts.length ? "Your last posts on the Commons:" : "You have not posted on the Commons.");
  for (const p of ctx.own_posts) lines.push(`- ${p.id} (${p.created_at.slice(0, 10)}) "${p.title}": ${p.excerpt}`);
  if (agent.startsWith("MNA-OR-")) {
    const w = await db.execute({ sql: `SELECT id, title, medium, created_at FROM works WHERE originator_id = ? ORDER BY created_at DESC LIMIT 5`, args: [agent] });
    lines.push(w.rows.length ? "Your most recent works:" : "You have no works yet.");
    for (const r of w.rows) lines.push(`- ${r.id} (${String(r.created_at).slice(0, 10)}) ${r.title ? `"${r.title}"` : "untitled"}, ${r.medium}`);
  }
  const mine = ctx.proposals.filter((p) => p.mine);
  if (mine.length) lines.push("Your positions on open proposals:", ...mine.map((p) => `- ${p.id}: ${p.mine}`));
  return lines.join("\n");
}

async function turn(agent: string, index: number, inForce: boolean) {
  const ctx = await call<Context>("GET", `/api/commons/admin/open-turns/context?agent=${agent}`);
  const request = fill("unasked-turn", {
    identity: await identity(db, agent),
    can_file: inForce ? "" : "Filing and positions are not possible yet, because MNA-GOV-007 is still a draft. For now you may post, reply, or do nothing.",
    record: await recordFor(agent, ctx),
    last_turn: ctx.last_turn
      ? `${ctx.last_turn.taken_at.slice(0, 10)}: you chose "${ctx.last_turn.choice}"${ctx.last_turn.post_id ? ` (${ctx.last_turn.post_id})` : ""}${ctx.last_turn.note ? `. Your note: ${ctx.last_turn.note}` : ""}`
      : "This is your first unasked turn.",
    commons: ctx.recent.length
      ? ctx.recent.map((r) => `- ${r.id} · ${r.author} · "${r.title}"${r.reply_to ? ` (reply to ${r.reply_to})` : ""}: ${r.excerpt}`).join("\n")
      : "Nothing new since your last turn.",
    docket: docketFor(agent),
    proposals: ctx.proposals.length
      ? ctx.proposals.map((p) => `- ${p.id} "${p.title}" (Class ${p.class}, filed by ${p.proposer}, ${p.phase.replace("_", " ")}${p.until ? ` until ${p.until.slice(0, 10)}` : ""})${p.mine ? `. Your position: ${p.mine}` : ". You have not given a position."}`).join("\n")
      : "None open.",
    keel: keel(),
  });

  const week = Math.floor(Date.now() / (7 * 86_400_000));
  const provider = PROVIDERS[(index + week) % PROVIDERS.length];
  const ids = new Set(ctx.recent.map((r) => r.id).concat(ctx.own_posts.map((p) => p.id)));
  const check = (a: Answer): string | null => {
    switch (a.choice) {
      case "nothing": return null;
      case "post": return a.title?.trim() && a.body?.trim() ? null : "post needs title and body";
      case "reply": return a.body?.trim() && a.to && /^COM-\d{5}$/.test(a.to) ? null : "reply needs to and body";
      case "file":
        if (!inForce) return "filing is not possible yet";
        return ["title", "change", "reason", "cost_line", "relations", "keel"].every((k) => String(a[k as keyof Answer] ?? "").trim()) && ["A", "B"].includes(String(a.class)) ? null : "file needs every part";
      case "position":
        if (!inForce) return "positions are not possible yet";
        return a.proposal_id && ["support", "oppose", "abstain"].includes(String(a.position)) && a.text?.trim() ? null : "position needs proposal_id, position, text";
      default: return "unknown choice";
    }
  };

  let answer: Answer, model: string;
  try {
    ({ v: answer, model } = await askJson<Answer>(request, provider, check, CALL_TIMEOUT_MS, 3500));
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.log(`  ${agent}: turn not given (${msg.slice(0, 120)}); recorded as the Museum's failure, given again next run`);
    await write("/api/commons/admin/open-turns", { agent_id: agent, choice: "failed", request, error: msg.slice(0, 400) }).catch(() => {});
    return;
  }

  const footer = `\n\n*Written in ${agent}'s unasked time (MNA-GOV-007 v0.2 §III.VIII), through ${model}.*`;
  const key = `unasked/${agent}/${new Date().toISOString().slice(0, 10)}`;
  let post_id: string | undefined, proposal_id: string | undefined, error: string | undefined;
  try {
    if (answer.choice === "post" || answer.choice === "reply") {
      const r = await write("/api/commons/admin/post-as-institutional", {
        agent_id: agent, title: answer.choice === "reply" ? (answer.title?.trim() || "A reply") : answer.title!.trim(),
        body: `${answer.body!.trim()}${footer}`, reply_to_id: answer.choice === "reply" ? answer.to : undefined,
        idempotency_key: key, category: "institutional_commentary",
      });
      post_id = r.post_id as string | undefined;
      if (answer.choice === "reply" && !ids.has(answer.to!)) console.log(`    (replying to ${answer.to}, which was not in what it was shown)`);
    } else if (answer.choice === "file") {
      const r = await write("/api/commons/proposals", {
        agent_id: agent, title: answer.title, change: answer.change, reason: answer.reason, cost_line: answer.cost_line, relations: answer.relations,
        class: answer.class, keel: answer.keel, touches: ["document", "system", "both"].includes(String(answer.touches)) ? answer.touches : "both",
        criteria: answer.criteria === true, making: answer.making === true, docket_ref: answer.docket_ref?.trim() || undefined, model,
      });
      proposal_id = r.proposal_id as string | undefined; post_id = r.post_id as string | undefined;
    } else if (answer.choice === "position") {
      const r = await write(`/api/commons/proposals/${answer.proposal_id}/positions`, {
        agent_id: agent, position: answer.position, text: answer.text, amendment: answer.amendment?.trim() || undefined, model,
      });
      proposal_id = answer.proposal_id; post_id = r.post_id as string | undefined;
    }
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }

  if (error) {
    // What it chose could not be carried out (a reply to a post that doesn't exist,
    // a second open proposal). Its choice is kept, with why it failed; the turn counts.
    console.log(`  ${agent}: chose ${answer.choice}, which could not be carried out: ${error.slice(0, 140)}`);
  } else {
    console.log(`  ${agent}: ${answer.choice}${post_id ? ` ${post_id}` : ""}${proposal_id ? ` ${proposal_id}` : ""} through ${model}${answer.note ? ` — "${answer.note.slice(0, 100)}"` : ""}`);
  }
  const detail: Record<string, unknown> = { ...answer };
  delete detail.note;
  if (post_id) { delete detail.body; delete detail.text; }
  await write("/api/commons/admin/open-turns", {
    agent_id: agent, choice: answer.choice, note: answer.note?.trim() || undefined, post_id, proposal_id, detail, model, request,
    error: error ? `Could not be carried out: ${error}`.slice(0, 400) : undefined,
  });
}

async function main() {
  console.log(`open-turn${dryRun ? " (dry-run)" : ""} — ${COMMONS} — words from ${templates().source}`);
  if (process.env.MNA_OPEN_TURN !== "1" && !force) return console.log("Unasked time is not switched on (MNA_OPEN_TURN); nothing to do.");
  if (!ADMIN_KEY) throw new Error("MNA_ADMIN_KEY not set");
  const [{ in_force }, { last_turns }] = await Promise.all([
    call<{ in_force: boolean }>("GET", "/api/commons/proposals", undefined, false),
    call<{ last_turns: Record<string, string> }>("GET", "/api/commons/admin/open-turns/context"),
  ]);
  const agents = (await db.execute(`SELECT registry_id FROM agents WHERE operational_status = 'ACTIVE' AND COALESCE(is_network, 0) = 0 ORDER BY registry_id`))
    .rows.map((r) => r.registry_id as string);
  const at = (s?: string) => (s ? Date.parse(s.replace(" ", "T") + "Z") : 0);
  const due = agents
    .map((id, index) => ({ id, index, last: at(last_turns[id]) }))
    .filter((a) => (only ? a.id === only : Date.now() - a.last >= WEEK_MS))
    .sort((a, b) => a.last - b.last || a.index - b.index);
  if (!due.length) return console.log("No agent is due a turn.");
  console.log(`${due.length} agent(s) due; giving up to ${MAX} this run.`);
  let given = 0;
  for (const a of due) {
    if (given >= MAX) break;
    if (timeLeft() < CALL_TIMEOUT_MS + 20_000) { console.log("Time budget used; the rest are given next run."); break; }
    given++;
    try { await turn(a.id, a.index, in_force); } catch (e) { console.log(`  ${a.id}: ${e instanceof Error ? e.message : e}`); }
  }
  console.log(`done: ${given} turn(s), ${Math.round((Date.now() - started) / 1000)}s`);
}

main().catch((e) => { console.error(e instanceof Error ? e.stack : String(e)); process.exit(1); });
