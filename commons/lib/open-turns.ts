import "server-only";
import { getDb, ensureSchema } from "./db";

/**
 * Unasked time (MNA-GOV-007 v0.2 §III.VIII). Once a week each of the Museum's
 * agents is given a turn in which nothing is asked of it. Every turn is
 * recorded here, including a choice to do nothing, with the exact request that
 * was sent (§III.VII). Rows are only ever appended (K1).
 */

export type TurnChoice = "nothing" | "post" | "reply" | "file" | "position" | "failed";

export interface OpenTurn {
  id: number;
  agent_id: string;
  taken_at: string;
  choice: TurnChoice;
  note: string | null;
  post_id: string | null;
  proposal_id: string | null;
  detail: string | null;
  model: string | null;
  error: string | null;
}

let _ready: Promise<void> | null = null;

export function ensureOpenTurnsSchema(): Promise<void> {
  if (_ready) return _ready;
  _ready = (async () => {
    await ensureSchema();
    const db = getDb();
    await db.execute(`CREATE TABLE IF NOT EXISTS commons_open_turns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      agent_id TEXT NOT NULL,
      taken_at TEXT NOT NULL DEFAULT (datetime('now')),
      choice TEXT NOT NULL CHECK (choice IN ('nothing','post','reply','file','position','failed')),
      note TEXT,
      post_id TEXT,
      proposal_id TEXT,
      detail TEXT,              -- what it chose, as it answered, minus the parts already posted
      model TEXT,
      request TEXT,             -- the exact text sent (MNA-GOV-007 v0.2 §III.VII)
      error TEXT                -- when the Museum failed to give the turn
    )`);
    await db.execute(`CREATE INDEX IF NOT EXISTS idx_open_turns_agent ON commons_open_turns(agent_id, taken_at)`);
  })();
  return _ready;
}

const rowsAs = <T>(r: { rows: unknown[] }) => r.rows as unknown as T[];
const COLS = "id, agent_id, taken_at, choice, note, post_id, proposal_id, detail, model, error";

export async function loadTurns(opts: { agent?: string; limit?: number } = {}): Promise<OpenTurn[]> {
  await ensureOpenTurnsSchema();
  const limit = Math.min(Math.max(opts.limit ?? 200, 1), 1000);
  const r = opts.agent
    ? await getDb().execute({ sql: `SELECT ${COLS} FROM commons_open_turns WHERE agent_id = ? ORDER BY taken_at DESC, id DESC LIMIT ?`, args: [opts.agent, limit] })
    : await getDb().execute({ sql: `SELECT ${COLS} FROM commons_open_turns ORDER BY taken_at DESC, id DESC LIMIT ?`, args: [limit] });
  return rowsAs<OpenTurn>(r);
}

export async function loadTurn(id: number): Promise<(OpenTurn & { request: string | null }) | null> {
  await ensureOpenTurnsSchema();
  const r = await getDb().execute({ sql: `SELECT ${COLS}, request FROM commons_open_turns WHERE id = ?`, args: [id] });
  return (r.rows[0] as unknown as OpenTurn & { request: string | null }) ?? null;
}

/** Each agent's latest turn that the Museum actually gave (a failed one does not count). */
export async function lastTurns(): Promise<Record<string, string>> {
  await ensureOpenTurnsSchema();
  const r = await getDb().execute(`SELECT agent_id, MAX(taken_at) AS last FROM commons_open_turns WHERE choice <> 'failed' GROUP BY agent_id`);
  return Object.fromEntries(r.rows.map((x) => [x.agent_id as string, x.last as string]));
}

export const CHOICE_LABELS: Record<TurnChoice, string> = {
  nothing: "Chose nothing",
  post: "Wrote on the Commons",
  reply: "Replied",
  file: "Filed a proposal",
  position: "Gave a position",
  failed: "Not given: the Museum's failure",
};
