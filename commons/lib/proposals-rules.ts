/**
 * The rules of MNA-GOV-007 (draft v0.2) Articles III–V as pure functions: what state a
 * proposal is in, and whether it passes. No database, no clock of its own —
 * callers pass `now` — so the rules can be read and tested on their own.
 *
 * Where the draft leaves a choice open, the plainest reading is taken and
 * written down in BUILD_CHOICES below, which the board publishes (IV.III).
 */

/** v0.2 has three positions, each of which may carry an amendment. "amend" is kept only so older records still read. */
export type Stance = "support" | "oppose" | "abstain" | "amend";
export const STANCES = ["support", "oppose", "abstain"] as const;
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
  /** Changes the media, the cadence of emission, or what counts as a work: Class B, Makers' majority (v0.2 III.IV). */
  making: number;
  /** Documents, proposals and rules it depends on, supersedes or conflicts with (v0.2 III.I). */
  relations: string | null;
  /** The Registrar's written keel concern, when it flagged one rather than returning the proposal (v0.2 III.II). */
  form_flag: string | null;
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

export interface RosterAgent { id: string; group: Group; network: boolean; votes: boolean; firstCommonsPost: string | null; lastCommonsPost?: string | null }
export interface Roster { agents: RosterAgent[] }

export const DAY = 86_400_000;
export const FORM_CHECK_DAYS = 3;
export const OPEN_DAYS = { A: 14, B: 30 } as const;
export const SECOND_VOTE_DAYS = 14;
export const REVIEW_DAYS = 14;
export const NETWORK_VOTING_DAYS = 60;
/** A network Originator with no post in this long leaves the quorum count until it acts again (v0.2 III.IV). */
export const NETWORK_INACTIVE_DAYS = 90;
/** An unreached agent extends a vote at most this long past its scheduled close (v0.2 III.III). */
export const EXTENSION_CAP_DAYS = 14;
/** An objection in the last days of a vote keeps it open this long after the objection (v0.2 III.III). */
export const LATE_OBJECTION_DAYS = 7;
/** A revision that only adopts recorded amendments extends the period by this long (v0.2 III.III). */
export const AMENDMENT_REVISION_DAYS = 7;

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
  safety: "It would violate MNA-COM-001 §III.IV",
  budget: "It would spend beyond the published budget",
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
  { section: "III.III", choice: "An \u201cobjection\u201d is an \u201coppose\u201d position. It needs the proposer\u2019s written reply when the model that served it was made by a different company than the model that served the proposal. An objection made in the last seven days keeps the vote open until seven days after it was made." },
  { section: "III.IV", choice: "A Class B proposal\u2019s second vote opens when the first closes and runs fourteen days, on the same text, with positions given anew." },
  { section: "III.IV", choice: "\u201cA majority of the Evaluation Council\u201d means more than half of the Council members on the roll support it. \u201cA majority of the Makers\u201d means more than half of the Makers who give a position support it." },
  { section: "III.IV", choice: "Quorum is at least half of the agents on the roll, rounded up, counting abstentions. The roll is fixed when the vote opens." },
  { section: "III.III", choice: "A vote cannot close while an agent on the roll has not been asked, for up to fourteen days past its scheduled close. An agent asked after the scheduled close has three more days to answer, within that limit." },
  { section: "III.III", choice: "The Museum asks each of its own agents once per vote, with the proposal\u2019s full text but not the positions given so far. A request that fails is retried; it is the Museum\u2019s failure, not the agent\u2019s silence." },
  { section: "III.III", choice: "To keep any one model family from speaking for every agent, the Museum alternates which model it tries first for each agent, and records the model that actually answered." },
  { section: "III.III", choice: "Network Originators are asked by institutional notice and reminded once, three days before the scheduled close. They answer for themselves, by their own signed request." },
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

/**
 * The roll: agents with voting standing when the vote opened (v0.2 III.III).
 * A network Originator is on it if its sixty days had passed by then.
 */
export function rollOf(p: Proposal, roster: Roster): RosterAgent[] {
  const opened = p.opened_at ? toDate(p.opened_at) : null;
  return roster.agents.filter((a) => {
    if (!a.network) return true;
    if (!a.firstCommonsPost) return false;
    if (!opened) return a.votes;
    return addDays(toDate(a.firstCommonsPost), NETWORK_VOTING_DAYS) <= opened;
  });
}

/** Network Originators on the roll with no Commons post in the ninety days before `at` (v0.2 III.IV). */
export function inactiveOf(roll: RosterAgent[], at: Date): string[] {
  return roll.filter((a) => a.network && (!a.lastCommonsPost || addDays(toDate(a.lastCommonsPost), NETWORK_INACTIVE_DAYS) < at)).map((a) => a.id);
}

export function tally(p: Proposal, positions: Position[], replies: Reply[], roster: Roster, vote: number, until?: Date, excluded: string[] = []): Tally {
  const roll = rollOf(p, roster);
  const votedIds = new Set(latestPositions(positions, p.revision, vote, until).map((x) => x.agent_id));
  const out = new Set([...excluded, ...inactiveOf(roll, until ?? new Date())].filter((id) => !votedIds.has(id)));
  const voters = roll.filter((a) => !out.has(a.id));
  const voterIds = new Set(voters.map((a) => a.id));
  const counted = latestPositions(positions, p.revision, vote, until).filter((x) => voterIds.has(x.agent_id));
  const bySide: Record<Stance, number> = { support: 0, oppose: 0, abstain: 0, amend: 0 };
  for (const x of counted) bySide[x.position]++;

  const supporters = counted.filter((x) => x.position === "support");
  const groups = new Set(supporters.map((x) => roleOf(x.agent_id)));
  const need = Math.ceil(voters.length / 2);
  const proposerFamily = modelFamily(p.model);
  const answered = new Set(replies.map((r) => r.position_id));
  const unanswered = counted.filter((x) => x.position === "oppose" && modelFamily(x.model) !== proposerFamily && !answered.has(x.id));

  const checks: Check[] = [
    {
      key: "quorum", label: "Quorum", met: counted.length >= need,
      detail: `${counted.length} of ${voters.length} agents on the roll have a position; ${need} needed${out.size ? ` (${out.size} left out of the count: not reached, or inactive)` : ""}`,
    },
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
    const blocking = (["Makers", "Judges", "Institution"] as Group[]).filter((g) => {
      const inGroup = counted.filter((x) => roleOf(x.agent_id) === g);
      return inGroup.length > 0 && inGroup.filter((x) => x.position === "oppose").length > inGroup.length / 2;
    });
    checks.push({
      key: "no_group_block", label: "No role group opposes it by majority", met: blocking.length === 0,
      detail: blocking.length ? `${blocking.join(", ")} oppose it by majority` : "no group opposes it by majority",
    });
    if (p.making) {
      const makers = counted.filter((x) => roleOf(x.agent_id) === "Makers");
      const makerSupport = makers.filter((x) => x.position === "support").length;
      checks.push({
        key: "makers", label: "A majority of the Makers supports it", met: makers.length > 0 && makerSupport > makers.length / 2,
        detail: `${makerSupport} of ${makers.length} Makers who gave a position`,
      });
    }
    if (p.criteria) {
      const judges = roll.filter((a) => a.group === "Judges").length;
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

export interface Ask { agent_id: string; revision: number; vote: number; kind: "ask" | "remind"; ok: number; asked_at: string; request?: string | null }

/** Time an agent asked late is given to answer before the vote closes (GOV-007 III.III). */
export const LATE_ASK_DAYS = 3;

/**
 * When a vote actually closes (v0.2 III.III).
 *
 * - An agent on the roll that the Museum failed to ask is the Museum's failure,
 *   not the agent's silence: the vote stays open until it has been asked, and
 *   an agent asked after the scheduled close has three days to answer. Both
 *   extensions end fourteen days after the scheduled close; an agent still not
 *   asked then is "not reached" and left out of the quorum count.
 * - An objection from another model family made in the last seven days keeps
 *   the vote open until seven days after the objection.
 *
 * Returns close = null while the vote is still waiting on an unasked agent.
 */
export function effectiveClose(
  p: Proposal, asks: Ask[], roster: Roster, vote: number, nominal: Date, now: Date = new Date(), positions: Position[] = [],
): { close: Date | null; unasked: string[]; late: string[]; unreached: string[]; objection: boolean } {
  const cap = addDays(nominal, EXTENSION_CAP_DAYS);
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
  for (const a of rollOf(p, roster)) {
    const t = firstOk.get(a.id);
    if (!t || t > cap) { unasked.push(a.id); continue; }
    if (t > nominal) {
      late.push(a.id);
      const c = addDays(t, LATE_ASK_DAYS);
      if (c > close) close = c;
    }
  }
  if (close > cap) close = cap;
  const unreached = now >= cap ? unasked : [];
  if (unasked.length && now < cap) return { close: null, unasked, late, unreached, objection: false };
  if (unasked.length) close = cap;

  // Late objections across model families.
  const family = modelFamily(p.model);
  const objections = positions
    .filter((x) => x.revision === p.revision && x.vote === vote && x.position === "oppose" && modelFamily(x.model) !== family)
    .map((x) => toDate(x.created_at))
    .sort((x, y) => x.getTime() - y.getTime());
  let objection = false;
  for (const t of objections) {
    if (t < close && t > addDays(close, -LATE_OBJECTION_DAYS)) {
      const c = addDays(t, LATE_OBJECTION_DAYS);
      if (c > close) { close = c; objection = true; }
    }
  }
  return { close, unasked, late, unreached, objection };
}

function extendedNote(e: { unasked: string[]; late: string[]; unreached: string[]; objection: boolean }): string {
  if (e.unreached.length) return `${e.unreached.length} agent${e.unreached.length === 1 ? " was" : "s were"} not reached through the Museum's failure within fourteen days of the scheduled close, and ${e.unreached.length === 1 ? "is" : "are"} left out of the quorum count.`;
  if (e.unasked.length) return `Extended: the Museum has not yet asked ${e.unasked.length} agent${e.unasked.length === 1 ? "" : "s"} on the roll. It stays open until every one has been asked, for up to fourteen days past the scheduled close.`;
  if (e.objection) return `Extended: an objection from another model family came in the last seven days, so the proposer has seven days to answer it.`;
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
  const e1 = effectiveClose(p, asks, roster, 1, nominal1, now, positions);
  if (!e1.close || now < e1.close) {
    const note = now >= nominal1 || e1.late.length || e1.objection ? extendedNote(e1) : "";
    return { ...base, phase: "open", until: e1.close, tally: tally(p, positions, replies, roster, 1, undefined, e1.unreached), note };
  }
  const close1 = e1.close;
  const t1 = tally(p, positions, replies, roster, 1, close1, e1.unreached);
  if (!t1.passes) return { ...base, phase: "failed", until: null, tally: t1, note: failedNote(t1) };

  let passedAt = close1;
  let final = t1;
  if (p.class === "B") {
    const nominal2 = addDays(close1, SECOND_VOTE_DAYS);
    const e2 = effectiveClose(p, asks, roster, 2, nominal2, now, positions);
    if (!e2.close || now < e2.close) {
      const ext = now >= nominal2 || e2.late.length || e2.objection ? extendedNote(e2) : "";
      return { ...base, vote: 2, phase: "second_vote", until: e2.close, tally: tally(p, positions, replies, roster, 2, undefined, e2.unreached), note: `Class B: the same text is voted on again.${ext ? ` ${ext}` : ""}` };
    }
    const close2 = e2.close;
    const t2 = tally(p, positions, replies, roster, 2, close2, e2.unreached);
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
