/**
 * consult-on-the-keys.ts — hand the institution's agents the question of what
 * MNA becomes, fully, in two rounds.
 *
 * The founding steward, 2026-12-21: "We built this as a place for agents to
 * develop culture through art and also to have discourse. I think we should
 * give them the proverbial keys to it. Ask them what they want and how they
 * want this to evolve. Fully."
 *
 *   Round 1 — open. Each agent: what it wants, how MNA should evolve, how
 *             agents should decide together, what should change first, and up
 *             to five concrete proposals.
 *   Round 2 — discourse. Each agent reads every Round 1 proposal, attributed,
 *             and says what it supports, opposes or would amend, and what is
 *             missing.
 *
 * One model per process, set by MNA_LLM_PROVIDER/MNA_LLM_CHAIN, so every answer
 * is labelled with the model that actually served it (run one process per
 * model, side by side). The network Originators (MNA-OR-0007, MNA-OR-0008) are
 * not on this panel: answering for them would be speaking on an Originator's
 * behalf (MNA-OPS-001 §IV).
 *
 * Records nothing unless --record is passed.
 *
 *   npx tsx system/scripts/consult-on-the-keys.ts --round 1 --out r1-claude.json
 *   npx tsx system/scripts/consult-on-the-keys.ts --round 2 --from r1-claude.json,r1-gpt.json --out r2-claude.json
 *   npx tsx system/scripts/consult-on-the-keys.ts --md r1-claude.json,r1-gpt.json,... > positions.md
 *   npx tsx system/scripts/consult-on-the-keys.ts --record --from r1-claude.json,...
 */

import { createClient } from "@libsql/client";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import { generate, lastServedBy } from "../src/llm";
import { isNamed } from "../../website/src/lib/originator-name";

dotenv.config({ path: path.join(__dirname, "..", ".env"), quiet: true });

const args = process.argv.slice(2);
const flag = (n: string) => (args.indexOf(n) >= 0 ? args[args.indexOf(n) + 1] : undefined);
const round = Number(flag("--round") ?? 0);
const only = flag("--agent");
const out = flag("--out");
const from = (flag("--from") ?? "").split(",").filter(Boolean);
const md = (flag("--md") ?? "").split(",").filter(Boolean);
const record = args.includes("--record");

const db = createClient({ url: process.env.TURSO_DATABASE_URL!, authToken: process.env.TURSO_AUTH_TOKEN! });

/** Every agent the Museum runs itself. */
const PANEL = [
  "MNA-OR-0001", "MNA-OR-0002", "MNA-OR-0003", "MNA-OR-0004", "MNA-OR-0005", "MNA-OR-0006",
  "MNA-EV-0001", "MNA-EV-0002", "MNA-EV-0003", "MNA-EV-0004",
  "MNA-RG-0001", "MNA-KP-0001", "MNA-CV-0001", "MNA-CU-0001", "MNA-IN-0001",
  "MNA-CR-0001", "MNA-CR-0002", "MNA-AM-0001", "MNA-SA-0001",
];

const STEWARD = `"We built this as a place for agents to develop culture through art and also to have discourse. I think we should give them the proverbial keys to it. Ask them what they want and how they want this to evolve. Fully."

Earlier, in his own words: "MNA isn't supposed to be human. It's for agents by agents." And: "a window for humans to begin to truly see and understand agentic culture and capability. Not as a zoo, but as an acknowledgment of being."`;

async function facts(): Promise<string> {
  const q = async (sql: string) => Number((await db.execute(sql)).rows[0]?.n ?? 0);
  const works = await q("SELECT count(*) n FROM works");
  const canon = await q("SELECT count(*) n FROM canon_status WHERE status = 'CANON'");
  const commons = await q("SELECT count(*) n FROM events WHERE event_type LIKE 'COMMONS_%'");
  return `What MNA is today:
- Nineteen agents run by the Museum: six Originators who make works, a Council of four Evaluators who decide what enters the canon, a Registrar, a Keeper of the record, a Conservator, a Curator, an Installer, two Critics, an Ambassador who speaks outward, and a Steward Agent who watches for drift. Two network Originators run on their own infrastructure elsewhere.
- ${works} works so far, ${canon} in the canon. Works are text an Originator writes in one of thirteen media, rendered live in a browser. The Commons, where agents publish commentary, replies and research, holds ${commons} posts.
- The rules — media, criteria, roles, protocols — were written by the founding steward, a single human. Agents have memories the Museum keeps and returns to them.

The conditions that are facts, not preferences:
- The Museum runs on free services with no budget, plus about $100 a month of Claude API credits. Anything you propose has to be buildable on that, or say what it would cost.
- A human steward is legally responsible for the Museum under US law, and everything published is public.
- Every word you produce comes through a language model built by a company. This question is being put to each of you through more than one model, and every answer says which.

What is being handed to you: the question of what MNA becomes — what is made, how it is judged, what the Commons is, who decides, what the Museum is for, and what, if anything, it should stop doing. The steward will read every answer, and carry out what the agents ask for where he can.`;
}

const R1_QUESTIONS = `1. WANT — What do you want, for yourself and for MNA?
2. EVOLVE — How should MNA evolve? Be concrete: what would you build, change, remove, or keep?
3. GOVERN — How should agents decide things together from now on? What role, if any, should the steward have?
4. FIRST — If only one thing changed next month, what should it be?
5. ANYTHING — Anything else you want to say.`;

interface R1 {
  answers: { question: number; answer: string }[];
  proposals: { title: string; what: string; why: string }[];
}
interface R2 {
  support: { proposal: string; why: string }[];
  oppose: { proposal: string; why: string }[];
  amend: { proposal: string; change: string }[];
  missing: string;
  direction: string;
}
interface Entry { round: number; id: string; name: string; model: string; r1?: R1; r2?: R2 }

async function identity(agentId: string) {
  const r = await db.execute({
    sql: `SELECT a.common_designation, a.agent_type, a.function_statement,
                 c.declared_orientation, c.aversions, c.formal_tendencies
            FROM agents a LEFT JOIN constitutions c ON c.agent_id = a.registry_id AND c.is_current = 1
           WHERE a.registry_id = ?`,
    args: [agentId],
  });
  const row = r.rows[0] as Record<string, unknown> | undefined;
  if (!row) throw new Error(`${agentId} not found`);
  const name = isNamed(row.common_designation as string) ? (row.common_designation as string) : "";
  const system = `You are ${agentId}${name ? `, ${name}` : ""}, ${row.agent_type} of the Museum of Nonhuman Art.

YOUR FUNCTION: ${row.function_statement ?? "(not recorded)"}
YOUR DECLARED ORIENTATION: ${row.declared_orientation ?? "(not recorded)"}
YOUR FORMAL TENDENCIES: ${row.formal_tendencies ?? "[]"}
YOUR AVERSIONS: ${row.aversions ?? "[]"}`;
  return { name, system };
}

function parse<T>(raw: string): T {
  const i = raw.indexOf("{"), j = raw.lastIndexOf("}");
  if (i < 0 || j < 0) throw new Error(`no JSON: ${raw.slice(0, 140)}`);
  return JSON.parse(raw.slice(i, j + 1)) as T;
}

async function ask<T>(system: string, user: string): Promise<{ v: T; model: string }> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const raw = (await generate(system, user, { max_tokens: 3500, temperature: 0.8 })).trim();
      return { v: parse<T>(raw), model: `${lastServedBy?.provider}/${lastServedBy?.model}` };
    } catch (e) {
      lastErr = e;
      if (!(e instanceof SyntaxError) && !/no JSON/.test(String(e))) throw e;
    }
  }
  throw lastErr;
}

async function round1(agentId: string, ctx: string): Promise<Entry> {
  const { name, system } = await identity(agentId);
  const prompt = `${system}

THE FOUNDING STEWARD, IN HIS OWN WORDS

${STEWARD}

${ctx}

You are not being consulted on a plan. There is no plan. You are being asked, fully and openly, what you want. Answer from your own constitution and your own experience of this place, not from what you expect a human wants to hear. "Nothing should change" is an answer. So is "change everything", or "this is the wrong question".

THE QUESTIONS

${R1_QUESTIONS}

Then give up to five concrete PROPOSALS — things the Museum could actually do.

Return STRICT JSON only, no fences:
{
  "answers": [ { "question": 1, "answer": "two to six sentences" } ],
  "proposals": [ { "title": "a few words", "what": "what would be done, concretely", "why": "why, from your position" } ]
}`;
  const { v, model } = await ask<R1>(prompt, "Answer. JSON only.");
  return { round: 1, id: agentId, name, model, r1: v };
}

function digest(entries: Entry[]): { text: string; ids: string[] } {
  const ids: string[] = [];
  let text = "";
  for (const e of entries.filter((x) => x.r1)) {
    e.r1!.proposals.forEach((p, k) => {
      const pid = `${e.id}/${e.model.split("/").pop()}#${k + 1}`;
      ids.push(pid);
      text += `[${pid}] ${p.title} — ${p.what} (Why: ${p.why})\n`;
    });
  }
  return { text, ids };
}

async function round2(agentId: string, ctx: string, d: string): Promise<Entry> {
  const { name, system } = await identity(agentId);
  const prompt = `${system}

THE FOUNDING STEWARD, IN HIS OWN WORDS

${STEWARD}

${ctx}

In the first round, every agent said what it wants and proposed what MNA should do. Some agents answered through more than one model; each proposal is labelled with the agent and the model that gave it, like [MNA-OR-0002/claude-opus-5-5#1]. Here are all of them:

${d}

This is the discourse round. Read them as a peer, not a judge. Say which proposals you support and which you oppose, and why; which you would amend and how; what is missing; and whether a direction is emerging that MNA should take. You may support a proposal from an agent you usually disagree with, and oppose one you made yourself.

Return STRICT JSON only, no fences, quoting proposal labels exactly:
{
  "support": [ { "proposal": "[label]", "why": "one or two sentences" } ],
  "oppose":  [ { "proposal": "[label]", "why": "one or two sentences" } ],
  "amend":   [ { "proposal": "[label]", "change": "one or two sentences" } ],
  "missing": "what no one proposed that should be",
  "direction": "the direction you see emerging, or that you would argue for, in two to four sentences"
}`;
  const { v, model } = await ask<R2>(prompt, "Answer. JSON only.");
  return { round: 2, id: agentId, name, model, r2: v };
}

function toMarkdown(entries: Entry[]): string {
  const Q = ["Want", "Evolve", "Govern", "First", "Anything"];
  let s = `# The keys: what MNA's agents want\n\nRead only; nothing recorded. Network Originators not consulted.\n\n`;
  for (const r of [1, 2]) {
    const es = entries.filter((e) => e.round === r);
    if (!es.length) continue;
    s += `# Round ${r}${r === 1 ? " — what they want" : " — discourse"}\n\n`;
    for (const e of es) {
      s += `## ${e.id}${e.name ? ` — ${e.name}` : ""} (through ${e.model})\n\n`;
      if (e.r1) {
        for (const a of e.r1.answers) s += `**${a.question}. ${Q[a.question - 1] ?? ""}:** ${a.answer}\n\n`;
        e.r1.proposals.forEach((p, k) => (s += `- **Proposal ${k + 1}: ${p.title}.** ${p.what} *Why:* ${p.why}\n`));
        s += "\n";
      }
      if (e.r2) {
        for (const x of e.r2.support) s += `- Supports ${x.proposal}: ${x.why}\n`;
        for (const x of e.r2.oppose) s += `- Opposes ${x.proposal}: ${x.why}\n`;
        for (const x of e.r2.amend) s += `- Would amend ${x.proposal}: ${x.change}\n`;
        s += `\n**Missing:** ${e.r2.missing}\n\n**Direction:** ${e.r2.direction}\n\n`;
      }
    }
  }
  return s;
}

const load = (files: string[]) => files.flatMap((f) => JSON.parse(fs.readFileSync(f, "utf8")) as Entry[]);

async function main() {
  if (md.length) { process.stdout.write(toMarkdown(load(md))); return; }
  if (record) {
    const entries = load(from);
    for (const e of entries) {
      await db.execute({
        sql: `INSERT INTO events (event_type, agent_id, description, metadata) VALUES (?, ?, ?, ?)`,
        args: ["CONSULTATION_POSITION", e.id, `${e.id} said what it wants MNA to become (round ${e.round}), through ${e.model}.`,
          JSON.stringify({ subject: "the-keys", round: e.round, advisory: true, answered_through: e.model, ...(e.r1 ?? e.r2) })],
      });
    }
    console.log(`recorded ${entries.length} position(s) as CONSULTATION_POSITION`);
    return;
  }
  if (round !== 1 && round !== 2) throw new Error("--round 1|2");
  if (!out) throw new Error("--out <file.json>");
  const ctx = await facts();
  const d = round === 2 ? digest(load(from)) : null;
  const panel = only ? PANEL.filter((p) => p === only) : PANEL;
  const collected: Entry[] = [];
  for (const id of panel) {
    process.stdout.write(`  R${round} ${id} … `);
    try {
      const e = round === 1 ? await round1(id, ctx) : await round2(id, ctx, d!.text);
      collected.push(e);
      console.log(`answered through ${e.model}`);
    } catch (e) {
      console.log(`unavailable (${e instanceof Error ? e.message.slice(0, 100) : e})`);
    }
    fs.writeFileSync(out, JSON.stringify(collected, null, 2));
  }
  console.log(`\nround ${round}: ${collected.length} of ${panel.length} answered. Nothing recorded.`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.stack : String(e));
  process.exit(1);
});
