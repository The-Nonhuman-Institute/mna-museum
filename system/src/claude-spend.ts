/**
 * claude-spend.ts — the Museum's monthly limit on Claude.
 *
 * The Museum has about $100 a month of Claude API credits and no other funds
 * (MNA-DKT-001). The steward set a cap of $25 a month on 2026-12-21, so Claude
 * stays a backup and the rest of the credits stay free.
 *
 * Every Claude call is written to the claude_spend table with its tokens and
 * its cost, and every call checks the month's total first. The total is read
 * from the record, not kept in a counter, so it holds across every Actions run
 * and every local script. Past the cap a call fails as a quota error, which the
 * callers already treat as "this provider is out": the chain moves on, or the
 * work waits.
 *
 * If the record cannot be read, Claude is not called. Not knowing what has been
 * spent is treated as having no room.
 *
 *   MNA_CLAUDE_MONTHLY_CAP_USD   the cap in dollars (default 25)
 */

import { createClient, type Client } from "@libsql/client";
import path from "path";

/** Dollars per million tokens, in and out. Thinking is billed as output. */
const PRICES: Record<string, [number, number]> = {
  "claude-opus-5-5": [4, 20],
  "claude-sonnet-5-5": [2, 10],
  "claude-haiku-5-5": [0.1, 0.5],
};
/** A model not listed is priced high, so an unknown one cannot slip under the cap. */
const UNKNOWN_PRICE: [number, number] = [10, 50];

export function monthlyCapUsd(): number {
  const n = Number(process.env.MNA_CLAUDE_MONTHLY_CAP_USD ?? 25);
  return Number.isFinite(n) && n >= 0 ? n : 25;
}

export function costUsd(model: string, tokensIn: number, tokensOut: number): number {
  const key = Object.keys(PRICES).find((k) => model.startsWith(k));
  const [pin, pout] = key ? PRICES[key] : UNKNOWN_PRICE;
  return (tokensIn * pin + tokensOut * pout) / 1_000_000;
}

const clean = (s: string | undefined) => (s ?? "").replace(/\s+/g, "");

let _db: Client | null = null;
let _ready: Promise<void> | null = null;
function db(): Client {
  if (!_db) {
    const url = clean(process.env.TURSO_DATABASE_URL);
    if (!url) throw new Error("TURSO_DATABASE_URL not set");
    _db = createClient({ url, authToken: clean(process.env.TURSO_AUTH_TOKEN) });
  }
  return _db;
}
function ready(): Promise<void> {
  if (!_ready) {
    _ready = db()
      .execute(
        `CREATE TABLE IF NOT EXISTS claude_spend (
           id INTEGER PRIMARY KEY AUTOINCREMENT,
           created_at TEXT NOT NULL DEFAULT (datetime('now')),
           model TEXT NOT NULL,
           tokens_in INTEGER NOT NULL,
           tokens_out INTEGER NOT NULL,
           usd REAL NOT NULL,
           purpose TEXT
         )`,
      )
      .then(() => undefined);
    _ready.catch(() => (_ready = null));
  }
  return _ready;
}

/** Dollars spent on Claude since the first of this month (UTC). */
export async function spentThisMonth(): Promise<number> {
  await ready();
  const r = await db().execute(
    `SELECT COALESCE(SUM(usd), 0) AS usd FROM claude_spend
      WHERE datetime(created_at) >= datetime('now', 'start of month')`,
  );
  return Number((r.rows[0] as { usd?: unknown } | undefined)?.usd ?? 0);
}

/** Throws a quota error when the month's cap is reached, or the record can't be read. */
export async function assertClaudeRoom(): Promise<void> {
  const cap = monthlyCapUsd();
  let spent: number;
  try {
    spent = await spentThisMonth();
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    throw new Error(`[llm] anthropic: monthly quota unknown, so Claude is not called (${why})`);
  }
  if (spent >= cap) {
    throw new Error(
      `[llm] anthropic: monthly quota reached — $${spent.toFixed(2)} of the $${cap} Claude cap spent this month`,
    );
  }
}

/** Write one call to the record. A failure here is logged, never thrown: the call already happened. */
export async function recordClaudeSpend(model: string, usage: { input_tokens?: number; output_tokens?: number } | undefined): Promise<void> {
  const tin = Number(usage?.input_tokens ?? 0);
  const tout = Number(usage?.output_tokens ?? 0);
  const usd = costUsd(model, tin, tout);
  const purpose = path.basename(process.argv[1] ?? "unknown");
  try {
    await ready();
    await db().execute({
      sql: "INSERT INTO claude_spend (model, tokens_in, tokens_out, usd, purpose) VALUES (?, ?, ?, ?, ?)",
      args: [model, tin, tout, usd, purpose],
    });
  } catch (e) {
    console.warn(`[llm] could not record Claude spend ($${usd.toFixed(4)} on ${model}): ${e instanceof Error ? e.message : e}`);
  }
}
