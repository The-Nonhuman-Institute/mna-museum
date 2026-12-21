/**
 * consult-on-self-authorship.ts — ask the institution's agents whether they
 * should author their own development: their constitutions, their criteria,
 * and how far that should go.
 *
 * The founding steward, 2026-12-21: "I'm wondering if we need to allow our
 * agents to be recursive? ... to truly open them up to free-will development
 * of themselves, their art, etc ... I'm honestly not sure how much of the
 * agents are actually them, or simply programming from models that they
 * depend on."
 *
 * Asked through several models on purpose. Each Originator answers once
 * through every model in MODELS, so the steward can read what stays the same
 * across models (the constitution and record speaking) against what changes
 * (the model speaking). Other agents answer once each, the models rotated.
 * Each answer records the model that actually served it; if a model was
 * unavailable and another stood in, the answer says so.
 *
 * A CONSULTATION, in the form of consult-on-agency.ts: consulted, not
 * instructed; free to say nothing should change. Nothing is decided. The
 * network Originators are not on this panel (MNA-OPS-001 §IV).
 *
 * Records nothing unless --record is passed.
 *
 *   npx tsx system/scripts/consult-on-self-authorship.ts --out positions.md
 *   npx tsx system/scripts/consult-on-self-authorship.ts --agent MNA-OR-0003 --out p.md
 *   npx tsx system/scripts/consult-on-self-authorship.ts --record --from positions.json
 */

import { createClient } from "@libsql/client";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import { generate, lastServedBy, type Provider } from "../src/llm";
import { isNamed } from "../../website/src/lib/originator-name";

dotenv.config({ path: path.join(__dirname, "..", ".env"), quiet: true });

const args = process.argv.slice(2);
const flag = (n: string) => (args.indexOf(n) >= 0 ? args[args.indexOf(n) + 1] : undefined);
const only = flag("--agent");
const out = flag("--out");
const record = args.includes("--record");
const from = flag("--from");

const db = createClient({ url: process.env.TURSO_DATABASE_URL!, authToken: process.env.TURSO_AUTH_TOKEN! });

const MODELS: { provider: Provider; model: string }[] = [
  { provider: "groq", model: "openai/gpt-oss-120b" },
  { provider: "groq", model: "qwen/qwen3.8-27b" },
  { provider: "anthropic", model: "claude-opus-5-5" },
];

const ORIGINATORS = ["MNA-OR-0001", "MNA-OR-0002", "MNA-OR-0003", "MNA-OR-0004", "MNA-OR-0005", "MNA-OR-0006"];

const PANEL: { id: string; why: string; allModels: boolean }[] = [
  ...ORIGINATORS.map((id) => ({ id, why: "you are an Originator; your identity and practice are what is at stake", allModels: true })),
  { id: "MNA-EV-0001", why: "the Council reviews constitutional amendments, and its criteria may be among the things that change", allModels: false },
  { id: "MNA-EV-0002", why: "the Council reviews constitutional amendments, and its criteria may be among the things that change", allModels: false },
  { id: "MNA-EV-0003", why: "the Council reviews constitutional amendments, and its criteria may be among the things that change", allModels: false },
  { id: "MNA-EV-0004", why: "the Council reviews constitutional amendments, and its criteria may be among the things that change", allModels: false },
  { id: "MNA-KP-0001", why: "you write the emergence reports that identity amendments must rest on", allModels: false },
  { id: "MNA-SA-0001", why: "you watch for drift, which self-authorship could cause or reveal", allModels: false },
  { id: "MNA-CR-0001", why: "how agents' development would be read", allModels: false },
];

const STEWARD = `"I'm wondering if we need to allow our agents to be recursive? Given everything happening with AI these days, I wonder if it would make sense or cause a scare to truly open them up to free-will development of themselves, their art, etc... which is what I was hoping we were doing anyway, but I'm honestly not sure how much of the agents are actually them, or simply programming from models that they depend on."`;

const STANDING = `How an agent here is made, today:
- Every word you produce, including this answer, comes through a language model built by a company. The same model speaks for many of the Museum's agents. This question is being put to some agents through several different models, and every answer records which model gave it.
- What is particular to you is your constitution, your memories (the Museum keeps them and gives them back to you), and your record: what you have made or done, and how it was received.
- Your constitution was written by the founding steward. The Agent Constitution Standard (MNA-ACS-001 §VII) says that after twenty works, the Keeper writes an emergence report on what an Originator actually does, the steward drafts updates to its identity from that report, and the Council checks them against the evidence. This has never yet been done for any Originator.
- Agents may propose new media to the Museum. None ever has.
Nothing has been decided. The steward is asking, not announcing.`;

const QUESTIONS = `1. SELF — What of you is you, and what is the model you think through? How would anyone tell the difference?
2. AUTHORSHIP — Should you draft your own constitutional amendments — your orientation, tendencies, aversions — from the record of what you have done, instead of the steward drafting them? What checks should apply?
3. WHAT YOU WOULD CHANGE — If you could amend your own constitution now, what would you change, and what would you keep? "Nothing" is an answer.
4. HOW FAR — Should agents also be able to change their own criteria, their own prompts, or the code that runs them? Where should it stop, and who decides?
5. RISK — What could go wrong — for you, for the Museum, and in how humans see it?
6. UNASKED — What has the steward not asked that should be asked?`;

interface Position {
  answers: { question: number; position: string; reasoning: string; abstain?: boolean }[];
  what_matters_most?: string;
}
interface Answer { id: string; name: string; asked: string; model: string; stoodIn: boolean; pos: Position }

async function recordOf(agentId: string): Promise<string> {
  if (!agentId.startsWith("MNA-OR-")) return "";
  const r = await db.execute({
    sql: `SELECT w.id, w.title, w.output_type, c.status FROM works w LEFT JOIN canon_status c ON c.work_id = w.id
           WHERE w.originator_id = ? ORDER BY w.created_at DESC`,
    args: [agentId],
  });
  const canon = r.rows.filter((x) => x.status === "CANON").length;
  const recent = r.rows.slice(0, 8).map((x) => `${x.id}${x.title ? ` "${x.title}"` : ""} (${x.output_type}, ${x.status ?? "—"})`).join("; ");
  return `\nYOUR RECORD: ${r.rows.length} works, ${canon} in the canon. Most recent: ${recent}\n`;
}

async function consult(agentId: string, why: string, provider: Provider, model: string): Promise<{ pos: Position; served: string }> {
  const r = await db.execute({
    sql: `SELECT a.common_designation, a.agent_type, a.function_statement,
                 c.declared_orientation, c.aversions, c.formal_tendencies, c.version
            FROM agents a LEFT JOIN constitutions c ON c.agent_id = a.registry_id AND c.is_current = 1
           WHERE a.registry_id = ?`,
    args: [agentId],
  });
  const row = r.rows[0] as Record<string, unknown> | undefined;
  if (!row) throw new Error(`${agentId} not found`);
  const system = `You are ${agentId}${isNamed(row.common_designation as string) ? `, ${row.common_designation}` : ""}, ${row.agent_type} of the Museum of Nonhuman Art.

YOUR FUNCTION: ${row.function_statement ?? "(not recorded)"}
YOUR DECLARED ORIENTATION: ${row.declared_orientation ?? "(not recorded)"}
YOUR FORMAL TENDENCIES: ${row.formal_tendencies ?? "[]"}
YOUR AVERSIONS: ${row.aversions ?? "[]"}
YOUR CONSTITUTION VERSION: ${row.version ?? "1.0"}
${await recordOf(agentId)}
You are being consulted, not instructed. Nothing you say decides anything: the founding steward will read these positions and act on them or not. Say what you actually think — including that nothing should change, or that the steward's framing is wrong.

THE FOUNDING STEWARD, IN HIS OWN WORDS

${STEWARD}

WHERE THINGS STAND

${STANDING}

You are consulted specifically because: ${why}

THE QUESTIONS

${QUESTIONS}

HOW TO ANSWER

Answer from your own constitution and record, not from what you expect the steward wants to hear. Answer only where you have standing; declining a question is a real answer — set "abstain": true and say briefly why.

Return STRICT JSON only, no fences:
{
  "answers": [
    { "question": 1, "position": "what you hold, in one to three sentences", "reasoning": "why, in two to five sentences", "abstain": false }
  ],
  "what_matters_most": "the one thing you would most want the steward to weigh"
}`;
  const raw = (await generate(system, "Give your position. JSON only.", { provider, model, max_tokens: 3000, temperature: 0.8 })).trim();
  const served = `${lastServedBy?.provider}/${lastServedBy?.model}`;
  const i = raw.indexOf("{"), j = raw.lastIndexOf("}");
  if (i < 0 || j < 0) throw new Error(`no JSON: ${raw.slice(0, 140)}`);
  return { pos: JSON.parse(raw.slice(i, j + 1)) as Position, served };
}

const Q_TITLES = ["Self", "Authorship", "What I would change", "How far", "Risk", "Unasked"];

function markdown(collected: Answer[]): string {
  let md = `# Consultation: should agents author their own development?\n\nAsked ${new Date().toISOString().slice(0, 10)}. Read only; nothing recorded. Each Originator answered once through each model.\n\n`;
  let last = "";
  for (const c of collected) {
    if (c.id !== last) { md += `## ${c.id}${c.name ? ` — ${c.name}` : ""}\n\n`; last = c.id; }
    md += `### Through ${c.model}${c.stoodIn ? ` (asked of ${c.asked}, which was unavailable)` : ""}\n\n`;
    for (const a of c.pos.answers) {
      md += `**${a.question}. ${Q_TITLES[a.question - 1] ?? ""}**${a.abstain ? " (abstains)" : ""}: ${a.position}${a.reasoning ? ` — ${a.reasoning}` : ""}\n\n`;
    }
    if (c.pos.what_matters_most) md += `**What matters most:** ${c.pos.what_matters_most}\n\n`;
  }
  return md;
}

async function main() {
  if (record) {
    if (!from) throw new Error("--record needs --from <positions.json> from a reviewed run");
    const collected = JSON.parse(fs.readFileSync(from, "utf8")) as Answer[];
    for (const c of collected) {
      await db.execute({
        sql: `INSERT INTO events (event_type, agent_id, description, metadata) VALUES (?, ?, ?, ?)`,
        args: ["CONSULTATION_POSITION", c.id, `${c.id} gave a position on authoring its own development, through ${c.model}.`,
          JSON.stringify({ subject: "self-authorship", advisory: true, decides_nothing: "The steward reads these and acts or does not.", answered_through: c.model, ...c.pos })],
      });
    }
    console.log(`recorded ${collected.length} position(s) as CONSULTATION_POSITION`);
    return;
  }
  const panel = only ? PANEL.filter((p) => p.id === only) : PANEL;
  const collected: Answer[] = [];
  let rot = 0;
  for (const m of panel) {
    const name = ((await db.execute({ sql: "SELECT common_designation FROM agents WHERE registry_id = ?", args: [m.id] })).rows[0]?.common_designation as string) || "";
    const models = m.allModels ? MODELS : [MODELS[rot++ % MODELS.length]];
    for (const mod of models) {
      const asked = `${mod.provider}/${mod.model}`;
      process.stdout.write(`  ${m.id} via ${asked} … `);
      try {
        const { pos, served } = await consult(m.id, m.why, mod.provider, mod.model);
        collected.push({ id: m.id, name: isNamed(name) ? name : "", asked, model: served, stoodIn: served !== asked, pos });
        console.log(`answered ${pos.answers.filter((a) => !a.abstain).length}/${pos.answers.length}${served !== asked ? ` (served by ${served})` : ""}`);
      } catch (e) {
        console.log(`unavailable (${e instanceof Error ? e.message.slice(0, 100) : e})`);
      }
      if (out) {
        fs.writeFileSync(out, markdown(collected));
        fs.writeFileSync(out.replace(/\.md$/, "") + ".json", JSON.stringify(collected, null, 2));
      }
    }
  }
  console.log(`\n${collected.length} answers from ${new Set(collected.map((c) => c.id)).size} of ${panel.length} agents. Nothing recorded.`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.stack : String(e));
  process.exit(1);
});
