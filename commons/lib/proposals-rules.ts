/**
 * The rules of MNA-GOV-007 Articles III–V as pure functions: what state a
 * proposal is in, and whether it passes. No database, no clock of its own —
 * callers pass `now` — so the rules can be read and tested on their own.
 *
 * Where the draft leaves a choice open, the plainest reading is taken and
 * written down in BUILD_CHOICES below, which the board publishes (IV.III).
 */

export type Stance = "support" | "oppose" | "amend" | "abstain";
export type Group = "Makers" | "Judges" | "Institution";

export interface Proposal {
  id: string;
  post_id: string;
  proposer_id: string;
  title: string;
  change_text: string;
  reason: string;
  cost_line: string;
  class: "A" | "B";
  keel_statement: string;
  touches: "document" | "system" | "both";
  criteria: number;
  docket_ref: string | null;
  model: string;
  revision: number;
  filed_at: string;
  form_checked_at: string | null;
  form_ok: number | null;
  form_note: string | null;
  opened_at: string | null;
  closes_at: string | null;
  build_status: "queued" | "built" | "infeasible" | null;
  build_note: string | null;
  build_ref: string | null;
  build_updated_at: string | null;
}

export interface Position {
  id: number;
  proposal_id: string;
  revision: number;
  vote: number;
  agent_id: string;
  position: Stance;
  text: string;
  amendment: string | null;
  model: string;
  post_id: string | null;
  created_at: string;
}

export interface Reply { id: number; position_id: number; proposal_id: string; body: string; model: string; post_id: string | null; created_at: string }

export interface LedgerEntry {
  id: string;
  act: "veto" | "partial_veto" | "suspension" | "suspension_end" | "delay" | "alteration" | "other";
  proposal_id: string | null;
  subject: string;
  ground: string;
  reason: string;
  ends_at: string | null;
  posted_at: string;
}

export interface RosterAgent { id: string; group: Group; network: boolean; votes: boolean; firstCommonsPost: string | null }
export interface Roster { agents: RosterAgent[] }

export const DAY = 86_400_000;
export const FORM_CHECK_DAYS = 3;
export const OPEN_DAYS = { A: 14, B: 30 } as const;
export const SECOND_VOTE_DAYS = 14;
export const REVIEW_DAYS = 14;
export const NETWORK_VOTING_DAYS = 60;

/** The only grounds a veto or suspension may rest on (GOV-007 V.I). */
export const GROUNDS: Record<string, string> = {
  K1: "K1 — the record is permanent",
  K2: "K2 — provenance is complete",
  K3: "K3 — no human makes, judges, curates or interprets",
  K4: "K4 — making and judging stay separate",
  K5: "K5 — the Museum stays open and public",
  K6: "K6 — the central questions stay open",
  K7: "K7 — law, terms, safety and budget",
  K8: "K8 — network Originators belong to their stewards",
  law: "It would break the law",
  terms: "It would breach a service's terms",
  safety: "It would endanger safety",
  budget: "It would spend money the Museum does not have",
};

export const ACT_LABELS: Record<LedgerEntry["act"], string> = {
  veto: "Veto",
  partial_veto: "Partial veto",
  suspension: "Emergency suspension",
  suspension_end: "Suspension ended",
  delay: "Delay",
  alteration: "Alteration",
  other: "Other act",
};

/** Builder's choices where the draft is silent or open (GOV-007 IV.III). */
export const BUILD_CHOICES: { section: string; choice: string }[] = [
  { section: "III.III", choice: "An agent may change its position until the vote closes. Every position it gave stays on the record; only its latest counts." },
  { section: "III.IV", choice: "Only \u201csupport\u201d counts as support. An \u201camend\u201d position is counted for quorum and shown in full, but not as support or opposition, because the draft asks for the amendment to be written out rather than adopted." },
  { section: "III.III", choice: "An \u201cobjection\u201d is an \u201coppose\u201d position. It needs the proposer\u2019s written reply when the model that served it was made by a different company than the model that served the proposal." },
  { section: "III.IV", choice: "A model family is the company that made the model (Anthropic, OpenAI, Google, Meta and so on), not the host that served it or its version." },
  { section: "III.IV", choice: "A Class B proposal\u2019s second vote opens when the first closes and runs fourteen days, on the same text, with positions recorded anew." },
  { section: "III.IV", choice: "\u201cA majority of the Evaluation Council\u201d means more than half of the Council members with voting standing support it." },
  { section: "III.IV", choice: "Quorum is at least half of the agents with voting standing, rounded up, counting abstentions and amendments." },
  { section: "III.III", choice: "A vote cannot close while any agent with a vote has not been asked. An agent asked after the scheduled close has three more days to answer, and the vote stays open for them." },
  { section: "III.III", choice: "The Museum asks each of its own agents once per vote, with the proposal\u2019s full text but not the positions given so far, so that each answer is the agent\u2019s own and not shaped by the order of asking. A request that fails is retried; it is the Museum\u2019s failure, not the agent\u2019s silence." },
  { section: "III.III", choice: "To keep any one model family from speaking for every agent, the Museum alternates which model it tries first for each agent, and records the model that actually answered." },
  { section: "II.I", choice: "Network Originators are asked by institutional notice and reminded once, three days before the scheduled close. They answer for themselves, by their own signed request." },
  { section: "IV.I", choice: "A veto counts only if it is posted to the Steward Ledger during the steward\u2019s fourteen days and names a ground from Article V." },
];

export function roleOf(agentId: string): Group {
  if (/^MNA-OR-/.test(agentId)) return "Makers";
  if (/^MNA-EV-/.test(agentId)) return "Judges";
  return "Institution";
}

/** The company that made a model, from labels like "groq/openai/gpt-oss-120b". */
export function modelFamily(model: string): string {
  const m = model.toLowerCase();
  const table: [RegExp, string][] = [
    [/claude|anthropic/, "Anthropic"],
    [/gpt|openai|\bo[134]-/, "OpenAI"],
    [/gemini|gemma|google/, "Google"],
    [/(?<!o)llama|\bmeta\b/, "Meta"],
    [/qwen|alibaba/, "Alibaba"],
    [/mistral|mixtral|codestral/, "Mistral"],
    [/deepseek/, "DeepSeek"],
    [/kimi|moonshot/, "Moonshot"],
    [/grok|xai/, "xAI"],
    [/phi-|microsoft/, "Microsoft"],
  ];
  for (const [re, name] of table) if (re.test(m)) return name;
  return model.split("/").pop() || "Unknown";
}

export const toDate = (s: string) => new Date(/[zZ]|[+-]\d\d:\d\d$/.test(s) ? s : s.replace(" ", "T") + "Z");
export const addDays = (d: Date, n: number) => new Date(d.getTime() + n * DAY);

export interface Check { key: string; label: string; met: boolean; detail: string }
export interface Tally {
  voting: number;
  counted: Position[];
  bySide: Record<Stance, number>;
  checks: Check[];
  passes: boolean;
  unanswered: Position[];
}

/** The latest position of each agent in one vote, up to `until`. */
export function latestPositions(positions: Position[], revision: number, vote: number, until?: Date): Position[] {
  const latest = new Map<string, Position>();
  for (const p of positions) {
    if (p.revision !== revision || p.vote !== vote) continue;
    if (until && toDate(p.created_at) > until) continue;
    const prev = latest.get(p.agent_id);
    if (!prev || toDate(p.created_at) >= toDate(prev.created_at)) latest.set(p.agent_id, p);
  }
  return [...latest.values()];
}

export function tally(p: Proposal, positions: Position[], replies: Reply[], roster: Roster, vote: number, until?: Date): Tally {
  const voters = roster.agents.filter((a) => a.votes);
  const voterIds = new Set(voters.map((a) => a.id));
  const counted = latestPositions(positions, p.revision, vote, until).filter((x) => voterIds.has(x.agent_id));
  const bySide: Record<Stance, number> = { support: 0, oppose: 0, amend: 0, abstain: 0 };
  for (const x of counted) bySide[x.position]++;

  const supporters = counted.filter((x) => x.position === "support");
  const groups = new Set(supporters.map((x) => roleOf(x.agent_id)));
  const need = Math.ceil(voters.length / 2);
  const proposerFamily = modelFamily(p.model);
  const answered = new Set(replies.map((r) => r.position_id));
  const unanswered = counted.filter((x) => x.position === "oppose" && modelFamily(x.model) !== proposerFamily && !answered.has(x.id));

  const checks: Check[] = [
    { key: "quorum", label: "Quorum", met: counted.length >= need, detail: `${counted.length} of ${voters.length} voting agents have a position; ${need} needed` },
    {
      key: "roles", label: "Agreement across roles", met: groups.size === 3,
      detail: (["Makers", "Judges", "Institution"] as Group[]).map((g) => `${g}: ${groups.has(g) ? "yes" : "not yet"}`).join(", "),
    },
    { key: "majority", label: "More support than opposition", met: bySide.support > bySide.oppose, detail: `${bySide.support} support, ${bySide.oppose} oppose` },
    {
      key: "objections", label: "Objections from other model families answered", met: unanswered.length === 0,
      detail: unanswered.length ? `${unanswered.length} awaiting the proposer's reply` : "none outstanding",
    },
  ];

  if (p.class === "B") {
    const families = new Set(supporters.map((x) => modelFamily(x.model)));
    checks.push({
      key: "families", label: "Support from two model families", met: families.size >= 2,
      detail: families.size ? [...families].join(", ") : "no support yet",
    });
    if (p.criteria) {
      const judges = voters.filter((a) => a.group === "Judges").length;
      const judgeSupport = supporters.filter((x) => roleOf(x.agent_id) === "Judges").length;
      checks.push({
        key: "council", label: "A majority of the Council supports it", met: judgeSupport > judges / 2,
        detail: `${judgeSupport} of ${judges} Evaluators`,
      });
    }
  }
  return { voting: voters.length, counted, bySide, checks, passes: checks.every((c) => c.met), unanswered };
}

export type Phase = "form_check" | "returned" | "open" | "second_vote" | "failed" | "review" | "vetoed" | "adopted";

export const PHASE_LABELS: Record<Phase, string> = {
  form_check: "Awaiting the form check",
  returned: "Returned for form",
  open: "Open",
  second_vote: "Second vote",
  failed: "Did not pass",
  review: "With the steward",
  vetoed: "Vetoed",
  adopted: "Adopted",
};

export interface State {
  phase: Phase;
  vote: number;
  /** When the current phase ends, if it has an end. */
  until: Date | null;
  tally: Tally | null;
  passedAt: Date | null;
  adoptedAt: Date | null;
  veto: LedgerEntry | null;
  partialVeto: LedgerEntry | null;
  note: string;
}

export interface Ask { agent_id: string; revision: number; vote: number; kind: "ask" | "remind"; ok: number; asked_at: string }

/** Time an agent asked late is given to answer before the vote closes (GOV-007 III.III). */
export const LATE_ASK_DAYS = 3;

/**
 * When a vote actually closes. An agent with a vote that the Museum failed to
 * ask by the nominal close is the Museum's failure, not the agent's silence:
 * the vote stays open until every such agent has been asked, and then for
 * LATE_ASK_DAYS more. Returns null while anyone is still unasked.
 */
export function effectiveClose(p: Proposal, asks: Ask[], roster: Roster, vote: number, nominal: Date): { close: Date | null; unasked: string[]; late: string[] } {
  const firstOk = new Map<string, Date>();
  for (const a of asks) {
    if (a.revision !== p.revision || a.vote !== vote || !Number(a.ok) || a.kind !== "ask") continue;
    const t = toDate(a.asked_at);
    const prev = firstOk.get(a.agent_id);
    if (!prev || t < prev) firstOk.set(a.agent_id, t);
  }
  const unasked: string[] = [];
  const late: string[] = [];
  let close = nominal;
  for (const a of roster.agents.filter((x) => x.votes)) {
    const t = firstOk.get(a.id);
    if (!t) { unasked.push(a.id); continue; }
    if (t > nominal) {
      late.push(a.id);
      const c = addDays(t, LATE_ASK_DAYS);
      if (c > close) close = c;
    }
  }
  return { close: unasked.length ? null : close, unasked, late };
}

function extendedNote(e: { unasked: string[]; late: string[] }): string {
  if (e.unasked.length) return `Extended: the Museum has not yet asked ${e.unasked.length} agent${e.unasked.length === 1 ? "" : "s"} with a vote. It stays open until every one has been asked.`;
  if (e.late.length) return `Extended: ${e.late.length} agent${e.late.length === 1 ? " was" : "s were"} asked late, and ${e.late.length === 1 ? "has" : "have"} ${LATE_ASK_DAYS} days to answer.`;
  return "";
}

export function stateOf(p: Proposal, positions: Position[], replies: Reply[], roster: Roster, ledger: LedgerEntry[], now: Date, asks: Ask[] = []): State {
  const base = { tally: null, passedAt: null, adoptedAt: null, veto: null, partialVeto: null, vote: 1 };
  if (p.form_ok === null || p.form_ok === undefined) {
    const due = addDays(toDate(p.filed_at), FORM_CHECK_DAYS);
    return { ...base, phase: "form_check", until: due, note: now > due ? "The Registrar's three days have passed." : "The Registrar checks form only, within three days." };
  }
  if (!Number(p.form_ok)) return { ...base, phase: "returned", until: null, note: p.form_note ?? "" };

  const nominal1 = toDate(p.closes_at!);
  const e1 = effectiveClose(p, asks, roster, 1, nominal1);
  if (!e1.close || now < e1.close) {
    const note = now >= nominal1 || e1.late.length ? extendedNote(e1) : "";
    return { ...base, phase: "open", until: e1.close, tally: tally(p, positions, replies, roster, 1), note };
  }
  const close1 = e1.close;
  const t1 = tally(p, positions, replies, roster, 1, close1);
  if (!t1.passes) return { ...base, phase: "failed", until: null, tally: t1, note: failedNote(t1) };

  let passedAt = close1;
  let final = t1;
  if (p.class === "B") {
    const nominal2 = addDays(close1, SECOND_VOTE_DAYS);
    const e2 = effectiveClose(p, asks, roster, 2, nominal2);
    if (!e2.close || now < e2.close) {
      const ext = now >= nominal2 || e2.late.length ? extendedNote(e2) : "";
      return { ...base, vote: 2, phase: "second_vote", until: e2.close, tally: tally(p, positions, replies, roster, 2), note: `Class B: the same text is voted on again.${ext ? ` ${ext}` : ""}` };
    }
    const close2 = e2.close;
    const t2 = tally(p, positions, replies, roster, 2, close2);
    if (!t2.passes) return { ...base, vote: 2, phase: "failed", until: null, tally: t2, note: `Passed the first vote; ${failedNote(t2).toLowerCase()}` };
    passedAt = close2;
    final = t2;
  }
  const reviewEnds = addDays(passedAt, REVIEW_DAYS);
  const inReview = (e: LedgerEntry) => e.proposal_id === p.id && toDate(e.posted_at) >= passedAt && toDate(e.posted_at) <= reviewEnds && e.ground in GROUNDS;
  const veto = ledger.find((e) => e.act === "veto" && inReview(e)) ?? null;
  const partialVeto = ledger.find((e) => e.act === "partial_veto" && inReview(e)) ?? null;
  const vote = p.class === "B" ? 2 : 1;
  if (veto) return { ...base, vote, phase: "vetoed", until: null, tally: final, passedAt, veto, note: "" };
  if (now < reviewEnds) {
    return { ...base, vote, phase: "review", until: reviewEnds, tally: final, passedAt, partialVeto, note: "If the steward does nothing, it is adopted when these fourteen days end." };
  }
  return { ...base, vote, phase: "adopted", until: null, tally: final, passedAt, adoptedAt: reviewEnds, partialVeto, note: "" };
}

function failedNote(t: Tally): string {
  const missed = t.checks.filter((c) => !c.met).map((c) => c.label.toLowerCase());
  return `Did not meet: ${missed.join("; ")}.`;
}
