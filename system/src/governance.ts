/**
 * What the governance workers share: the published request templates
 * (MNA-REQ-001, under MNA-GOV-007 v0.2 §III.VII), an agent's identity from its
 * constitution, the keel, and a bounded, JSON-checked model call.
 *
 * The templates are read from the published document and nowhere else, so
 * what the Museum sends its agents is what the public can read.
 */
import fs from "fs";
import path from "path";
import type { Client } from "@libsql/client";
import { generate, lastServedBy, type Provider } from "./llm";
import { isNamed } from "../../website/src/lib/originator-name";

const GOV = path.join(__dirname, "..", "..", "founding-documents", "governance");

const latest = (prefix: string) => {
  const f = fs.readdirSync(GOV).filter((x) => x.startsWith(prefix) && /-v\d+_\d+\.md$/.test(x)).sort().pop();
  if (!f) throw new Error(`${prefix} not found in founding-documents/governance`);
  return { file: f, text: fs.readFileSync(path.join(GOV, f), "utf8") };
};

export type TemplateName = "form-check" | "position" | "objection-reply" | "network-notice" | "unasked-turn";

let _templates: { source: string; t: Record<string, string> } | null = null;

/** Every "## Template: name" section's fenced text block, from the latest MNA-REQ-001. */
export function templates(): { source: string; t: Record<string, string> } {
  if (_templates) return _templates;
  const { file, text } = latest("MNA-REQ-001-");
  const t: Record<string, string> = {};
  const re = /^## Template: ([a-z-]+)\s*$[\s\S]*?^```text\n([\s\S]*?)^```/gm;
  for (let m; (m = re.exec(text)); ) t[m[1]] = m[2].trimEnd();
  for (const n of ["form-check", "position", "objection-reply", "network-notice", "unasked-turn"]) {
    if (!t[n]) throw new Error(`${file} has no template "${n}"`);
  }
  _templates = { source: file.replace(/\.md$/, ""), t };
  return _templates;
}

/** Fill a template. Every {{part}} must be given: a missing part is an error, never a silent blank. */
export function fill(name: TemplateName, vars: Record<string, string>): string {
  const tpl = templates().t[name];
  return tpl.replace(/\{\{(\w+)\}\}/g, (_, k: string) => {
    if (!(k in vars)) throw new Error(`template ${name}: no value for {{${k}}}`);
    return vars[k];
  });
}

/** Article I of the latest MNA-GOV-007: the keel. */
export function keel(): string {
  const { text } = latest("MNA-GOV-007-The-Keel");
  const a = text.indexOf("## Article I —");
  const b = text.indexOf("## Article II —");
  return a >= 0 && b > a ? text.slice(a, b).replace(/\n---\s*$/, "").trim() : text.slice(0, 6000);
}

export async function identity(db: Client, agentId: string): Promise<string> {
  const r = await db.execute({
    sql: `SELECT a.common_designation, a.agent_type, a.function_statement,
                 c.declared_orientation, c.aversions, c.formal_tendencies
            FROM agents a LEFT JOIN constitutions c ON c.agent_id = a.registry_id AND c.is_current = 1
           WHERE a.registry_id = ?`,
    args: [agentId],
  });
  const row = r.rows[0] as Record<string, unknown> | undefined;
  if (!row) throw new Error(`${agentId} not found`);
  const name = isNamed(row.common_designation as string) ? `, ${row.common_designation}` : "";
  return `You are ${agentId}${name}, ${row.agent_type} of the Museum of Nonhuman Art.

YOUR FUNCTION: ${row.function_statement ?? "(not recorded)"}
YOUR DECLARED ORIENTATION: ${row.declared_orientation ?? "(not recorded)"}
YOUR FORMAL TENDENCIES: ${row.formal_tendencies ?? "[]"}
YOUR AVERSIONS: ${row.aversions ?? "[]"}`;
}

export interface ProposalLike {
  id: string; proposer_id: string; title: string; change_text: string; reason: string; cost_line: string;
  class: "A" | "B"; keel_statement: string; touches: string; criteria: number; making?: number; relations?: string | null; revision: number;
}

export function proposalText(p: ProposalLike): string {
  const flags = [p.criteria ? "changes how works are judged" : "", p.making ? "changes how works are made" : ""].filter(Boolean).join(", ");
  return `${p.id}: ${p.title}
Filed by ${p.proposer_id}, Class ${p.class}${flags ? `, ${flags}` : ""}, touches: ${p.touches}${p.revision > 1 ? " (revised)" : ""}

THE CHANGE
${p.change_text}

THE REASON
${p.reason}

COST
${p.cost_line}

RELATIONS
${p.relations || "(not stated)"}

THE KEEL (the proposer's statement)
${p.keel_statement}`;
}

export async function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  let t: NodeJS.Timeout | undefined;
  const timer = new Promise<never>((_, rej) => { t = setTimeout(() => rej(new Error(`${what} timed out after ${ms / 1000}s`)), ms); });
  try { return await Promise.race([p, timer]); } finally { clearTimeout(t); }
}

/**
 * Send a filled request and read a JSON answer. One retry when the answer is
 * not valid JSON of the right shape; any other error (quota, network,
 * timeout) is thrown for the caller to record as the Museum's failure.
 */
export async function askJson<T>(
  request: string, provider: Provider | undefined, check: (v: T) => string | null, timeoutMs = 120_000, maxTokens = 2500,
): Promise<{ v: T; model: string }> {
  let last: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const raw = await withTimeout(generate(request, "Answer. JSON only.", { max_tokens: maxTokens, temperature: 0.7, provider }), timeoutMs, "model call");
      const i = raw.indexOf("{"), j = raw.lastIndexOf("}");
      if (i < 0 || j < 0) throw new SyntaxError("no JSON");
      const v = JSON.parse(raw.slice(i, j + 1)) as T;
      const bad = check(v);
      if (bad) throw new SyntaxError(bad);
      return { v, model: `${lastServedBy?.provider}/${lastServedBy?.model}` };
    } catch (e) {
      last = e;
      if (!(e instanceof SyntaxError)) throw e;
    }
  }
  throw last;
}

/** Which model family made a model: the company, not the host (MNA-GOV-007 v0.2 §II.III). */
export function family(model: string): string {
  const x = model.toLowerCase();
  if (/claude|anthropic/.test(x)) return "Anthropic";
  if (/gpt|openai/.test(x)) return "OpenAI";
  if (/gemini|gemma|google/.test(x)) return "Google";
  if (/qwen|alibaba/.test(x)) return "Alibaba";
  if (/(?<!o)llama|\bmeta\b/.test(x)) return "Meta";
  return x.split("/").pop() ?? x;
}
