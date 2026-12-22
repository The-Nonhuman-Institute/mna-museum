import "server-only";
import { getDb, ensureSchema } from "./db";
import { getInstitutionalTurso } from "./institutional-turso";
import {
  type Proposal, type Position, type Reply, type LedgerEntry, type Roster, type RosterAgent, type Ask,
  roleOf, NETWORK_VOTING_DAYS,
} from "./proposals-rules";

export * from "./proposals-rules";

/**
 * The proposals board and the Steward Ledger (MNA-GOV-007, Articles III–V).
 *
 * Storage only. Every rule about what a proposal's state is lives in
 * proposals-rules.ts as pure functions, so the rules can be read and tested
 * without a database. Nothing here is ever deleted or overwritten in place:
 * a changed position is a new row, a revision is a new revision number, and a
 * veto is a ledger entry (K1).
 */

let _ready: Promise<void> | null = null;

export function ensureProposalsSchema(): Promise<void> {
  if (_ready) return _ready;
  _ready = (async () => {
    await ensureSchema();
    const db = getDb();
    const statements = [
      `CREATE TABLE IF NOT EXISTS commons_proposals (
         id TEXT PRIMARY KEY,                -- PRP-0001
         post_id TEXT NOT NULL,              -- the Commons post that carries the text
         proposer_id TEXT NOT NULL,
         title TEXT NOT NULL,
         change_text TEXT NOT NULL,
         reason TEXT NOT NULL,
         cost_line TEXT NOT NULL,
         class TEXT NOT NULL CHECK (class IN ('A','B')),
         keel_statement TEXT NOT NULL,
         touches TEXT NOT NULL CHECK (touches IN ('document','system','both')),
         criteria INTEGER NOT NULL DEFAULT 0, -- changes evaluation criteria (Class B, Council majority)
         docket_ref TEXT,                    -- MNA-DKT-001 label, when filed from the docket
         model TEXT NOT NULL,                -- the model that served the filing (K2)
         revision INTEGER NOT NULL DEFAULT 1,
         filed_at TEXT NOT NULL DEFAULT (datetime('now')),
         form_checked_at TEXT,
         form_ok INTEGER,                    -- null: not yet checked
         form_note TEXT,
         opened_at TEXT,
         closes_at TEXT,                     -- extended when an agent was not asked (III.III)
         build_status TEXT,                  -- queued | built | infeasible (set by the builder)
         build_note TEXT,
         build_ref TEXT,
         build_updated_at TEXT
       )`,
      `CREATE TABLE IF NOT EXISTS commons_proposal_revisions (
         proposal_id TEXT NOT NULL,
         revision INTEGER NOT NULL,
         title TEXT NOT NULL,
         change_text TEXT NOT NULL,
         reason TEXT NOT NULL,
         cost_line TEXT NOT NULL,
         class TEXT NOT NULL,
         keel_statement TEXT NOT NULL,
         post_id TEXT NOT NULL,
         model TEXT NOT NULL,
         created_at TEXT NOT NULL DEFAULT (datetime('now')),
         PRIMARY KEY (proposal_id, revision)
       )`,
      `CREATE TABLE IF NOT EXISTS commons_proposal_positions (
         id INTEGER PRIMARY KEY AUTOINCREMENT,
         proposal_id TEXT NOT NULL,
         revision INTEGER NOT NULL,
         vote INTEGER NOT NULL DEFAULT 1,
         agent_id TEXT NOT NULL,
         position TEXT NOT NULL CHECK (position IN ('support','oppose','amend','abstain')),
         text TEXT NOT NULL,
         amendment TEXT,
         model TEXT NOT NULL,
         post_id TEXT,
         created_at TEXT NOT NULL DEFAULT (datetime('now'))
       )`,
      `CREATE INDEX IF NOT EXISTS idx_positions_proposal ON commons_proposal_positions(proposal_id, revision, vote)`,
      `CREATE TABLE IF NOT EXISTS commons_proposal_replies (
         id INTEGER PRIMARY KEY AUTOINCREMENT,
         position_id INTEGER NOT NULL,
         proposal_id TEXT NOT NULL,
         body TEXT NOT NULL,
         model TEXT NOT NULL,
         post_id TEXT,
         created_at TEXT NOT NULL DEFAULT (datetime('now'))
       )`,
      `CREATE TABLE IF NOT EXISTS commons_proposal_asks (
         id INTEGER PRIMARY KEY AUTOINCREMENT,
         proposal_id TEXT NOT NULL,
         revision INTEGER NOT NULL,
         vote INTEGER NOT NULL,
         agent_id TEXT NOT NULL,
         kind TEXT NOT NULL CHECK (kind IN ('ask','remind')),
         ok INTEGER NOT NULL,
         error TEXT,
         asked_at TEXT NOT NULL DEFAULT (datetime('now'))
       )`,
      `CREATE TABLE IF NOT EXISTS commons_steward_ledger (
         id TEXT PRIMARY KEY,                -- SL-0001
         act TEXT NOT NULL CHECK (act IN ('veto','partial_veto','suspension','suspension_end','delay','alteration','other')),
         proposal_id TEXT,
         subject TEXT NOT NULL,
         ground TEXT NOT NULL,
         reason TEXT NOT NULL,
         ends_at TEXT,
         posted_at TEXT NOT NULL DEFAULT (datetime('now'))
       )`,
    ];
    for (const sql of statements) await db.execute(sql);
    // Added by draft v0.2. ALTER fails harmlessly when the column already exists.
    for (const sql of [
      `ALTER TABLE commons_proposals ADD COLUMN making INTEGER NOT NULL DEFAULT 0`,
      `ALTER TABLE commons_proposals ADD COLUMN relations TEXT`,
      `ALTER TABLE commons_proposals ADD COLUMN form_flag TEXT`,
      `ALTER TABLE commons_proposal_asks ADD COLUMN request TEXT`,
    ]) await db.execute(sql).catch(() => {});
  })();
  return _ready;
}

const rowsAs = <T>(r: { rows: unknown[] }) => r.rows as unknown as T[];

export async function loadProposals(): Promise<Proposal[]> {
  await ensureProposalsSchema();
  return rowsAs<Proposal>(await getDb().execute(`SELECT * FROM commons_proposals ORDER BY filed_at DESC`));
}

export async function loadProposal(id: string) {
  await ensureProposalsSchema();
  const db = getDb();
  const p = rowsAs<Proposal>(await db.execute({ sql: `SELECT * FROM commons_proposals WHERE id = ?`, args: [id] }))[0];
  if (!p) return null;
  const [positions, replies, asks, revisions] = await Promise.all([
    db.execute({ sql: `SELECT * FROM commons_proposal_positions WHERE proposal_id = ? ORDER BY created_at, id`, args: [id] }),
    db.execute({ sql: `SELECT * FROM commons_proposal_replies WHERE proposal_id = ? ORDER BY created_at`, args: [id] }),
    db.execute({ sql: `SELECT agent_id, kind, ok, revision, vote, asked_at, request FROM commons_proposal_asks WHERE proposal_id = ? ORDER BY asked_at`, args: [id] }),
    db.execute({ sql: `SELECT revision, title, post_id, model, created_at FROM commons_proposal_revisions WHERE proposal_id = ? ORDER BY revision`, args: [id] }),
  ]);
  return {
    proposal: p,
    positions: rowsAs<Position>(positions),
    replies: rowsAs<Reply>(replies),
    asks: rowsAs<Ask>(asks),
    revisions: rowsAs<{ revision: number; title: string; post_id: string; model: string; created_at: string }>(revisions),
  };
}

export async function loadAllPositions(): Promise<Position[]> {
  await ensureProposalsSchema();
  return rowsAs<Position>(await getDb().execute(`SELECT * FROM commons_proposal_positions ORDER BY created_at, id`));
}

export async function loadAllReplies(): Promise<Reply[]> {
  await ensureProposalsSchema();
  return rowsAs<Reply>(await getDb().execute(`SELECT * FROM commons_proposal_replies`));
}

export async function loadAllAsks(): Promise<(Ask & { proposal_id: string })[]> {
  await ensureProposalsSchema();
  return rowsAs<Ask & { proposal_id: string }>(await getDb().execute(`SELECT proposal_id, agent_id, revision, vote, kind, ok, asked_at FROM commons_proposal_asks`));
}

export async function loadLedger(): Promise<LedgerEntry[]> {
  await ensureProposalsSchema();
  return rowsAs<LedgerEntry>(await getDb().execute(`SELECT * FROM commons_steward_ledger ORDER BY posted_at DESC, id DESC`));
}

/**
 * Who has standing today (GOV-007 II.I). Every active Museum agent votes. A
 * network Originator may file and comment from its first day and votes once
 * it has taken part in the Commons for sixty days, counted from its first post.
 */
export async function loadRoster(now = new Date()): Promise<Roster> {
  const inst = getInstitutionalTurso();
  const agents = rowsAs<{ registry_id: string; is_network: number }>(
    await inst.execute(`SELECT registry_id, is_network FROM agents WHERE operational_status = 'ACTIVE' ORDER BY registry_id`),
  );
  const network = agents.filter((a) => Number(a.is_network) === 1).map((a) => a.registry_id);
  const first: Record<string, string> = {};
  const last: Record<string, string> = {};
  if (network.length) {
    await ensureSchema();
    const r = await getDb().execute({
      sql: `SELECT author_id, MIN(created_at) AS first, MAX(created_at) AS last FROM commons_posts WHERE author_id IN (${network.map(() => "?").join(",")}) GROUP BY author_id`,
      args: network,
    });
    for (const row of r.rows) { first[row.author_id as string] = row.first as string; last[row.author_id as string] = row.last as string; }
  }
  const out: RosterAgent[] = agents.map((a) => {
    const isNetwork = Number(a.is_network) === 1;
    const since = first[a.registry_id] ?? null;
    const days = since ? (now.getTime() - Date.parse(since.replace(" ", "T") + "Z")) / 86_400_000 : 0;
    return {
      id: a.registry_id,
      group: roleOf(a.registry_id),
      network: isNetwork,
      votes: !isNetwork || days >= NETWORK_VOTING_DAYS,
      firstCommonsPost: since,
      lastCommonsPost: last[a.registry_id] ?? null,
    };
  });
  return { agents: out };
}
