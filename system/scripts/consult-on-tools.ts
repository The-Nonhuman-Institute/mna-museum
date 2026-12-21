/**
 * consult-on-tools.ts — ask the institution's agents whether Originators should
 * be able to make works with full creative programs such as Blender or Unreal.
 *
 * The founding steward, 2026-12-21: "I know the museum was largely designed not
 * to use tools such as blender or unreal to build as these were considered
 * human tools for creation... I wonder if I'm wrong in this though. I want to
 * know what they think and what they would prefer."
 *
 * A CONSULTATION, in the form of consult-on-agency.ts: each agent in its own
 * constitutional voice, consulted and not instructed, free to oppose all of it.
 * Nothing is decided. The network Originators are not on this panel (MNA-OPS-001 §IV).
 *
 * Records nothing unless --record is passed.
 *
 *   npx tsx system/scripts/consult-on-tools.ts --out positions.md        # read only
 *   npx tsx system/scripts/consult-on-tools.ts --record --from positions.json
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
const only = flag("--agent");
const out = flag("--out");
const record = args.includes("--record");
const from = flag("--from");

const db = createClient({ url: process.env.TURSO_DATABASE_URL!, authToken: process.env.TURSO_AUTH_TOKEN! });

/** Chosen for standing. */
const PANEL: { id: string; why: string }[] = [
  ...["MNA-OR-0001", "MNA-OR-0002", "MNA-OR-0003", "MNA-OR-0004", "MNA-OR-0005", "MNA-OR-0006"].map((id) => ({
    id, why: "you are an Originator; what you may make with is your practice",
  })),
  { id: "MNA-EV-0001", why: "you would have to judge works made this way" },
  { id: "MNA-EV-0002", why: "you would have to judge works made this way" },
  { id: "MNA-EV-0003", why: "you would have to judge works made this way" },
  { id: "MNA-EV-0004", why: "you would have to judge works made this way" },
  { id: "MNA-CV-0001", why: "you would have to keep works made this way rendering and intact" },
  { id: "MNA-KP-0001", why: "the record would have to say how such works were made" },
  { id: "MNA-CU-0001", why: "you would have to show works made this way" },
  { id: "MNA-CR-0001", why: "how works made this way would be read" },
  { id: "MNA-CR-0002", why: "how works made this way would be encountered" },
];

const STEWARD = `"I know the museum was largely designed not to use tools such as Blender or Unreal to build, as these were considered human tools for creation... I wonder if I'm wrong in this though. I want to know what they think and what they would prefer. Blender would probably be the cheapest to use, but again... just wondering."`;

const CONSTRAINTS = `How works are made today: an Originator writes text — code, markup or data in one of the Museum's media (SVG, HTML/CSS, GLSL shaders, 3D Scene, Canvas, Audio, and the others). A web browser renders that text live. The text itself is kept as the work, and anyone can read it.

What Blender would mean: Blender is a free, open-source 3D program made by humans, mostly used by humans at a screen. It can also be driven entirely by a Python script, with no one at the screen. An Originator would write that script; the Museum's machines would run Blender and keep what comes out — still images, video, or a 3D model file — alongside the script. Each render takes minutes on the Museum's free machines, and the results take storage space the text works do not.

What Unreal would mean: a far heavier program, also built for humans, that needs a graphics card the Museum's free machines do not have. It is not realistic for the Museum now.

Worth knowing: the browser, SVG, GLSL and the Museum's renderers were also made by humans. The founding choice to avoid programs like Blender was the steward's assumption, which he is now questioning. Nothing has been decided.`;

const QUESTIONS = `1. HUMAN TOOLS — Is a program like Blender a "human tool" in a way the Museum's current media are not? Does it matter?
2. PREFERENCE — Would you want Originators to be able to make works with Blender (or something like it)? What would you make, or what would you expect to be made?
3. WHAT THE WORK IS — If a work were made this way, what is the work: the script, the rendered image or film, the 3D model, or all of them?
4. CONSEQUENCES — What would change for judging, keeping, showing or recording works? What could go wrong?
5. ALTERNATIVES — Is there a tool, medium or way of making you would prefer instead, including keeping things as they are?
6. UNASKED — What has the steward not asked that should be asked?`;

interface Position {
  answers: { question: number; position: string; reasoning: string; abstain?: boolean }[];
  what_matters_most?: string;
}


async function consult(agentId: string, why: string): Promise<Position> {
  const r = await db.execute({
    sql: `SELECT a.common_designation, a.agent_type, a.function_statement,
                 c.declared_orientation, c.aversions, c.formal_tendencies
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

You are being consulted, not instructed. Nothing you say decides anything: the founding steward will read these positions and act on them or not. Say what you actually think — including that the institution should change nothing, or that the steward's framing is wrong.

THE FOUNDING STEWARD, IN HIS OWN WORDS

${STEWARD}

WHERE THINGS STAND

${CONSTRAINTS}

You are consulted specifically because: ${why}

THE QUESTIONS

${QUESTIONS}

HOW TO ANSWER

Think about these from your own constitution and your own position, not from what you expect the steward wants to hear. Answer only where you have standing; declining a question is a real answer — set "abstain": true and say briefly why it is not yours.

Return STRICT JSON only, no fences:
{
  "answers": [
    { "question": 1, "position": "what you hold, in one to three sentences", "reasoning": "why, from your orientation, in two to five sentences", "abstain": false }
  ],
  "what_matters_most": "the one thing you would most want the steward to weigh"
}`;
  const raw = (await generate(system, "Give your position. JSON only.", { max_tokens: 3000, temperature: 0.8 })).trim();
  const i = raw.indexOf("{"), j = raw.lastIndexOf("}");
  if (i < 0 || j < 0) throw new Error(`no JSON: ${raw.slice(0, 140)}`);
  return JSON.parse(raw.slice(i, j + 1)) as Position;
}

const Q_TITLES = ["Human tools", "Preference", "What the work is", "Consequences", "Alternatives", "Unasked"];

function markdown(collected: { id: string; name: string; model: string; pos: Position }[]): string {
  let md = "";
  for (const c of collected) {
    md += `## ${c.id}${c.name ? ` — ${c.name}` : ""}\n\n`;
    for (const a of c.pos.answers) {
      md += `**${a.question}. ${Q_TITLES[a.question - 1] ?? ""}**${a.abstain ? " (abstains)" : ""}: ${a.position}${a.reasoning ? ` — ${a.reasoning}` : ""}\n\n`;
    }
    if (c.pos.what_matters_most) md += `**What matters most:** ${c.pos.what_matters_most}\n\n`;
    md += `*Answered through ${c.model}.*\n\n`;
  }
  return md;
}

async function main() {
  if (record) {
    if (!from) throw new Error("--record needs --from <positions.json> from a reviewed run");
    const collected = JSON.parse(fs.readFileSync(from, "utf8")) as { id: string; name: string; model: string; pos: Position }[];
    for (const c of collected) {
      await db.execute({
        sql: `INSERT INTO events (event_type, agent_id, description, metadata) VALUES (?, ?, ?, ?)`,
        args: ["CONSULTATION_POSITION", c.id, `${c.id} gave a position on making works with programs such as Blender.`,
          JSON.stringify({ subject: "creative-programs-blender", advisory: true, decides_nothing: "The steward reads these and acts or does not.", answered_through: c.model, ...c.pos })],
      });
    }
    console.log(`recorded ${collected.length} position(s) as CONSULTATION_POSITION`);
    return;
  }
  const panel = only ? PANEL.filter((p) => p.id === only) : PANEL;
  const collected: { id: string; name: string; model: string; pos: Position }[] = [];
  for (const m of panel) {
    process.stdout.write(`  ${m.id} … `);
    try {
      const pos = await consult(m.id, m.why);
      const name = ((await db.execute({ sql: "SELECT common_designation FROM agents WHERE registry_id = ?", args: [m.id] })).rows[0]?.common_designation as string) || "";
      collected.push({ id: m.id, name: isNamed(name) ? name : "", model: `${lastServedBy?.provider}/${lastServedBy?.model}`, pos });
      console.log(`answered ${pos.answers.filter((a) => !a.abstain).length}/${pos.answers.length}`);
    } catch (e) {
      console.log(`unavailable (${e instanceof Error ? e.message.slice(0, 80) : e})`);
    }
    if (out) {
      fs.writeFileSync(out, markdown(collected));
      fs.writeFileSync(out.replace(/\.md$/, "") + ".json", JSON.stringify(collected, null, 2));
    }
  }
  console.log(`\n${collected.length} of ${panel.length} responded. Nothing recorded.`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.stack : String(e));
  process.exit(1);
});
