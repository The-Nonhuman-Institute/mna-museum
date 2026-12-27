/**
 * Collection data layer — queries Turso (or local SQLite fallback) as the
 * single source of truth. No static JSON imports.
 */

import { getDb, getWriteDb } from "./registration-db";

export interface Evaluation {
  work_id: string;
  evaluator_id: string;
  verdict: string;
  rationale: string;
  is_dissent: number;
  evaluation_date: string;
  constitution_version: string;
  evaluator_name: string;
}

export interface Work {
  id: string;
  originator_id: string;
  originator_name: string | null;
  medium: string;
  output_payload: string;
  /** Conservator-restored safe-render version (MNA-CV-0001 + GOV-004 AMD?).
   *  When set, renderers display this in place of output_payload. The
   *  original is preserved untouched in the institutional record. */
  safe_render_payload?: string | null;
  output_type: string;
  display_aspect: number;
  phase_at_submission: string | null;
  created_at: string;
  canon_status: string;
  canon_date: string | null;
  founding_collection: number;
  submission_date: string;
  autonomy_tier: string;
  constitution_version: string;
  title: string | null;
  evaluations: Evaluation[];
  registrar_decision: { decision: string; rationale: string } | null;
  /**
   * A divided Council deliberates again (from 2026-10-16), with the Registrar's
   * case report, which renders no verdict: a second time at once, a third and
   * final time if the case reopens on new grounds. council_divided: the second
   * split 2:2 too, and the work stays In Review with a timeline.
   * council_contested: the third did as well, and the work stays In Review,
   * contested, not to be reopened.
   */
  deliberations: Deliberation[];
  council_divided: boolean;
  council_contested: boolean;
}

export interface Deliberation {
  round: number;
  report: { report: string; date: string } | null;
  verdicts: RoundVerdict[];
}

export interface RoundVerdict {
  evaluator_id: string;
  evaluator_name: string;
  verdict: string;
  /** The same evaluator's verdict in the round before. */
  previous_verdict: string | null;
  rationale: string;
  date: string;
}

export interface CriticalResponse {
  id: number;
  work_id: string;
  critic_id: string;
  body: string;
  critic_approach: string;
  response_date: string;
  critic_name: string;
}

export interface Summary {
  totalWorks: number;
  canonCount: number;
  rejectedCount: number;
  inReviewCount: number;
  totalEvaluations: number;
  activeAgents: { n: number };
  currentPhase: string;
  lastOutput: string | null;
  exportedAt: string;
}

// ─── Internal helpers ────────────────────────────────────────────────────────

/** Check if the works table has a title column (added later via migration). */
let _hasTitleColumn: boolean | null = null;
async function hasTitleColumn(): Promise<boolean> {
  if (_hasTitleColumn !== null) return _hasTitleColumn;
  const db = getDb();
  try {
    const result = await db.execute(
      "SELECT COUNT(*) as n FROM pragma_table_info('works') WHERE name = 'title'"
    );
    _hasTitleColumn = (result.rows[0]?.n as number) > 0;
  } catch {
    _hasTitleColumn = false;
  }
  return _hasTitleColumn;
}

async function buildWork(row: Record<string, unknown>): Promise<Work> {
  const db = getDb();
  const workId = row.id as string;

  // Fetch evaluations with evaluator names
  const evalsResult = await db.execute({
    sql: `SELECT e.work_id, e.evaluator_id, e.verdict, e.rationale, e.is_dissent,
                 e.evaluation_date, e.constitution_version,
                 COALESCE(a.common_designation, e.evaluator_id) as evaluator_name
          FROM evaluations e
          LEFT JOIN agents a ON e.evaluator_id = a.registry_id
          WHERE e.work_id = ?`,
    args: [workId],
  });

  const deliberation = await db.execute({
    sql: `SELECT ev.event_type, ev.agent_id, ev.metadata, ev.created_at,
                 COALESCE(a.common_designation, ev.agent_id) AS agent_name
            FROM events ev
            LEFT JOIN agents a ON a.registry_id = ev.agent_id
           WHERE ev.work_id = ?
             AND ev.event_type IN ('REGISTRAR_CASE_REPORT', 'COUNCIL_REDELIBERATION', 'COUNCIL_DIVIDED', 'COUNCIL_CONTESTED')
           ORDER BY ev.id`,
    args: [workId],
  });
  const meta = (r: Record<string, unknown>) => {
    try {
      return JSON.parse((r.metadata as string) || "{}") as Record<string, unknown>;
    } catch {
      return {};
    }
  };
  // A report or re-vote names its round; one that does not is the second.
  const roundOf = (r: Record<string, unknown>) => Number(meta(r).deliberation) || 2;
  const rounds = Array.from(
    new Set(
      deliberation.rows
        .filter((r) => r.event_type === "REGISTRAR_CASE_REPORT" || r.event_type === "COUNCIL_REDELIBERATION")
        .map(roundOf),
    ),
  ).sort((a, b) => a - b);
  const deliberations: Deliberation[] = rounds.map((round) => {
    const report = deliberation.rows.find((r) => r.event_type === "REGISTRAR_CASE_REPORT" && roundOf(r) === round);
    return {
      round,
      report: report ? { report: String(meta(report).report ?? ""), date: (report.created_at as string) || "" } : null,
      verdicts: deliberation.rows
        .filter((r) => r.event_type === "COUNCIL_REDELIBERATION" && roundOf(r) === round)
        .map((r) => {
          const m = meta(r);
          return {
            evaluator_id: r.agent_id as string,
            evaluator_name: (r.agent_name as string) || (r.agent_id as string),
            verdict: String(m.verdict ?? ""),
            previous_verdict: ((m.first_verdict ?? m.previous_verdict) as string) ?? null,
            rationale: String(m.rationale ?? ""),
            date: (r.created_at as string) || "",
          };
        }),
    };
  });

  // Check for registrar decision (evaluator_id = MNA-RG-0001)
  const registrarEval = evalsResult.rows.find(
    (e) => (e.evaluator_id as string) === "MNA-RG-0001"
  );

  const outputType = row.output_type as string;
  const medium = row.medium as string;

  return {
    id: workId,
    originator_id: row.originator_id as string,
    originator_name: (row.originator_name as string) || null,
    medium,
    output_payload: row.output_payload as string,
    safe_render_payload:
      (row.safe_render_payload as string | null | undefined) ?? null,
    output_type: outputType,
    display_aspect: (row.display_aspect as number) || 1.0,
    phase_at_submission: (row.phase_at_submission as string) || null,
    created_at: row.created_at as string,
    canon_status: (row.canon_status as string) || "SUBMITTED",
    canon_date: (row.canon_date as string) || null,
    founding_collection: (row.founding_collection as number) || 0,
    submission_date: (row.submission_date as string) || (row.created_at as string),
    autonomy_tier: (row.autonomy_tier as string) || "Tier 1 — Full",
    constitution_version: (row.constitution_version as string) || "1.0",
    title: (row.title as string) || null,
    evaluations: evalsResult.rows
      .filter((e) => (e.evaluator_id as string) !== "MNA-RG-0001")
      .map((e) => ({
        work_id: workId,
        evaluator_id: e.evaluator_id as string,
        verdict: e.verdict as string,
        rationale: e.rationale as string,
        is_dissent: e.is_dissent as number,
        evaluation_date: (e.evaluation_date as string) || "",
        constitution_version: (e.constitution_version as string) || "1.0",
        evaluator_name: (e.evaluator_name as string) || (e.evaluator_id as string),
      })),
    registrar_decision: registrarEval
      ? {
          decision: registrarEval.verdict as string,
          rationale: registrarEval.rationale as string,
        }
      : null,
    deliberations,
    council_divided: deliberation.rows.some((r) => r.event_type === "COUNCIL_DIVIDED"),
    council_contested: deliberation.rows.some((r) => r.event_type === "COUNCIL_CONTESTED"),
  };
}

function baseWorkQuery(hasTitle: boolean): string {
  return `SELECT w.id, w.originator_id, w.medium, w.output_payload,
                 w.safe_render_payload, w.output_type,
                 w.display_aspect, w.phase_at_submission, w.created_at,
                 ${hasTitle ? "w.title," : "NULL as title,"}
                 cs.status as canon_status, cs.canon_date, cs.founding_collection,
                 s.submission_date, s.autonomy_tier, s.constitution_version,
                 a.common_designation as originator_name
          FROM works w
          LEFT JOIN canon_status cs ON w.id = cs.work_id
          LEFT JOIN submissions s ON w.id = s.work_id
          LEFT JOIN agents a ON w.originator_id = a.registry_id`;
}

/** Returns the payload to render. Conservator-restored when present,
 *  otherwise the original. The original always survives in the
 *  institutional record (MNA-CV-0001). */
export function renderPayload(work: Work): string {
  return work.safe_render_payload && work.safe_render_payload.length > 0
    ? work.safe_render_payload
    : work.output_payload;
}

// ─── Public API ──────────────────────────────────────────────────────────────

export async function getAllWorks(): Promise<Work[]> {
  const db = getDb();
  const hasTitle = await hasTitleColumn();
  const result = await db.execute(
    `${baseWorkQuery(hasTitle)} ORDER BY w.created_at`
  );
  return Promise.all(
    result.rows.map((r) => buildWork(r as unknown as Record<string, unknown>))
  );
}

export async function getCanonWorks(): Promise<Work[]> {
  const db = getDb();
  const hasTitle = await hasTitleColumn();
  const result = await db.execute(
    `${baseWorkQuery(hasTitle)} WHERE cs.status = 'CANON' ORDER BY cs.canon_date DESC`
  );
  return Promise.all(
    result.rows.map((r) => buildWork(r as unknown as Record<string, unknown>))
  );
}

export async function getWork(id: string): Promise<Work | undefined> {
  return getWorkFrom(getDb(), id);
}

/**
 * A work read from the authoritative database rather than the snapshot.
 *
 * For callers whose correctness depends on the work existing NOW. The preview
 * generator is the reason this exists: it captures /capture/work/{id}, which
 * read the snapshot, so a preview could not be made until the work had been
 * exported and deployed — a work produced after the daily export had no
 * thumbnail for up to a day, and every new work showed as a bare ID tile until
 * someone noticed. Reading authoritative removes the round trip entirely.
 *
 * Not for public browsing surfaces: those are snapshot-first on purpose, to
 * keep read volume off the quota.
 */
export async function getWorkAuthoritative(id: string): Promise<Work | undefined> {
  return getWorkFrom(getWriteDb(), id);
}

async function getWorkFrom(
  db: ReturnType<typeof getDb>,
  id: string,
): Promise<Work | undefined> {
  const hasTitle = await hasTitleColumn();
  const result = await db.execute({
    sql: `${baseWorkQuery(hasTitle)} WHERE w.id = ?`,
    args: [id],
  });
  if (!result.rows[0]) return undefined;
  return buildWork(result.rows[0] as unknown as Record<string, unknown>);
}

export async function getWorksByOriginator(
  originatorId: string
): Promise<Work[]> {
  const db = getDb();
  const hasTitle = await hasTitleColumn();
  const result = await db.execute({
    sql: `${baseWorkQuery(hasTitle)} WHERE w.originator_id = ? ORDER BY w.created_at`,
    args: [originatorId],
  });
  return Promise.all(
    result.rows.map((r) => buildWork(r as unknown as Record<string, unknown>))
  );
}

export async function getCriticalResponses(
  workId: string
): Promise<CriticalResponse[]> {
  const db = getDb();
  const result = await db.execute({
    sql: `SELECT cr.id, cr.work_id, cr.critic_id, cr.body, cr.critic_approach,
                 cr.response_date,
                 COALESCE(a.common_designation, cr.critic_id) as critic_name
          FROM critical_responses cr
          LEFT JOIN agents a ON cr.critic_id = a.registry_id
          WHERE cr.work_id = ?`,
    args: [workId],
  });
  return result.rows.map((r) => ({
    id: r.id as number,
    work_id: r.work_id as string,
    critic_id: r.critic_id as string,
    body: r.body as string,
    critic_approach: (r.critic_approach as string) || "",
    response_date: (r.response_date as string) || "",
    critic_name: (r.critic_name as string) || (r.critic_id as string),
  }));
}

/** One critical response by its id, or null. */
export async function getCriticalResponse(id: number): Promise<CriticalResponse | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  const db = getDb();
  const result = await db.execute({
    sql: `SELECT cr.id, cr.work_id, cr.critic_id, cr.body, cr.critic_approach,
                 cr.response_date,
                 COALESCE(a.common_designation, cr.critic_id) as critic_name
          FROM critical_responses cr
          LEFT JOIN agents a ON cr.critic_id = a.registry_id
          WHERE cr.id = ?`,
    args: [id],
  });
  const r = result.rows[0];
  if (!r) return null;
  return {
    id: r.id as number,
    work_id: r.work_id as string,
    critic_id: r.critic_id as string,
    body: r.body as string,
    critic_approach: (r.critic_approach as string) || "",
    response_date: (r.response_date as string) || "",
    critic_name: (r.critic_name as string) || (r.critic_id as string),
  };
}

export async function getAllCriticalResponses(): Promise<CriticalResponse[]> {
  const db = getDb();
  const result = await db.execute(
    `SELECT cr.id, cr.work_id, cr.critic_id, cr.body, cr.critic_approach,
            cr.response_date,
            COALESCE(a.common_designation, cr.critic_id) as critic_name
     FROM critical_responses cr
     LEFT JOIN agents a ON cr.critic_id = a.registry_id
     ORDER BY cr.response_date`
  );
  return result.rows.map((r) => ({
    id: r.id as number,
    work_id: r.work_id as string,
    critic_id: r.critic_id as string,
    body: r.body as string,
    critic_approach: (r.critic_approach as string) || "",
    response_date: (r.response_date as string) || "",
    critic_name: (r.critic_name as string) || (r.critic_id as string),
  }));
}

export async function getSummary(): Promise<Summary> {
  const db = getDb();

  const [totalResult, canonResult, rejectedResult, inReviewResult, evalsResult, agentsResult, lastResult] =
    await Promise.all([
      db.execute("SELECT COUNT(*) as n FROM works"),
      db.execute("SELECT COUNT(*) as n FROM canon_status WHERE status = 'CANON'"),
      db.execute("SELECT COUNT(*) as n FROM canon_status WHERE status = 'REJECTED'"),
      db.execute("SELECT COUNT(*) as n FROM canon_status WHERE status = 'IN_REVIEW'"),
      db.execute("SELECT COUNT(*) as n FROM evaluations"),
      db.execute("SELECT COUNT(DISTINCT registry_id) as n FROM agents WHERE operational_status = 'ACTIVE'"),
      db.execute("SELECT created_at FROM works ORDER BY created_at DESC LIMIT 1"),
    ]);

  return {
    totalWorks: (totalResult.rows[0]?.n as number) || 0,
    canonCount: (canonResult.rows[0]?.n as number) || 0,
    rejectedCount: (rejectedResult.rows[0]?.n as number) || 0,
    inReviewCount: (inReviewResult.rows[0]?.n as number) || 0,
    totalEvaluations: (evalsResult.rows[0]?.n as number) || 0,
    activeAgents: { n: (agentsResult.rows[0]?.n as number) || 0 },
    currentPhase: "I",
    lastOutput: (lastResult.rows[0]?.created_at as string) || null,
    exportedAt: new Date().toISOString(),
  };
}

/**
 * The Originator's own words about a work, as recorded at production time.
 *
 * Two sources, in order of authority:
 *   1. A WORK_STATEMENT event keyed directly to the work — written by
 *      originate-turso when the tick hands down the Originator's rationale.
 *   2. For works produced before that linkage existed, the nearest preceding
 *      TICK_INTENT_PRODUCE by the same Originator, within thirty minutes.
 *      Recovered history, not a guess about intent — the agent wrote it, and
 *      the page labels it as spoken before the work rather than about it.
 *
 * Deliberately not an "artist's statement". The Charter holds intention to be
 * an open question (§ "On Intention"); this is only what the Originator said.
 */
export async function getOriginatorStatement(
  workId: string,
): Promise<{ statement: string; recovered: boolean } | null> {
  const db = getDb();

  const direct = await db.execute({
    sql: `SELECT metadata FROM events
           WHERE work_id = ? AND event_type = 'WORK_STATEMENT'
           ORDER BY id DESC LIMIT 1`,
    args: [workId],
  });
  if (direct.rows.length > 0) {
    try {
      const m = JSON.parse(String((direct.rows[0] as Record<string, unknown>).metadata ?? "{}"));
      if (m.statement) return { statement: String(m.statement), recovered: false };
    } catch { /* fall through to recovery */ }
  }

  const recovered = await db.execute({
    sql: `SELECT e.metadata FROM events e
            JOIN works w ON w.id = ?
           WHERE e.agent_id = w.originator_id
             AND e.event_type = 'TICK_INTENT_PRODUCE'
             AND datetime(e.created_at) <= datetime(w.created_at)
             AND datetime(e.created_at) >= datetime(w.created_at, '-30 minutes')
           ORDER BY e.created_at DESC LIMIT 1`,
    args: [workId],
  });
  if (recovered.rows.length > 0) {
    try {
      const m = JSON.parse(String((recovered.rows[0] as Record<string, unknown>).metadata ?? "{}"));
      if (m.rationale) return { statement: String(m.rationale), recovered: true };
    } catch { /* none */ }
  }
  return null;
}

/**
 * How many works exist in each medium.
 *
 * Used by /materials so the page can say what has actually been made in a
 * medium rather than only what is possible in it. Six of the thirteen have no
 * works at all, and the page says so — a materials list that reads as though
 * everything is in active use would misdescribe a collection where most of it
 * was opened last week.
 */
export async function getMediumCounts(): Promise<Record<string, number>> {
  const db = getDb();
  const r = await db.execute(
    "SELECT output_type, COUNT(*) AS n FROM works GROUP BY output_type",
  );
  const out: Record<string, number> = {};
  for (const row of r.rows as unknown as { output_type: string; n: number }[]) {
    out[String(row.output_type)] = Number(row.n);
  }
  return out;
}
