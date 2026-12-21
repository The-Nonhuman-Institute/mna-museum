/**
 * steward-ledger.ts — the founding steward's two writing tools under
 * MNA-GOV-007: posting to the Steward Ledger, and keeping the Build Queue.
 *
 * Both write to the public record. Run with --dry-run first.
 *
 *   npx tsx system/scripts/steward-ledger.ts post --act veto --ground K7 --proposal PRP-0003 \
 *       --subject "…" --reason "…" [--ends 2027-03-01] [--dry-run]
 *   npx tsx system/scripts/steward-ledger.ts build --proposal PRP-0001 --status queued|built|infeasible \
 *       --note "…" [--ref https://github.com/…/commit/…] [--dry-run]
 *
 * Acts: veto, partial_veto, suspension, suspension_end, delay, alteration, other.
 * Grounds: K1–K8, law, terms, safety, budget. Taste, merit and preference are
 * not grounds; the Commons refuses them (GOV-007 V.I).
 */
import dotenv from "dotenv";
import path from "path";

dotenv.config({ path: path.join(__dirname, "..", ".env"), quiet: true });
dotenv.config({ path: path.join(__dirname, "..", "..", "website", ".env"), quiet: true });

const args = process.argv.slice(2);
const cmd = args[0];
const flag = (n: string) => (args.indexOf(n) >= 0 ? args[args.indexOf(n) + 1] : undefined);
const dryRun = args.includes("--dry-run");
const COMMONS = process.env.COMMONS_ORIGIN || "https://commons.mnamuseum.org";

async function send(pathname: string, body: Record<string, unknown>) {
  console.log(`${dryRun ? "[dry-run] would POST" : "POST"} ${pathname}\n${JSON.stringify(body, null, 2)}`);
  if (dryRun) return;
  const key = process.env.MNA_ADMIN_KEY;
  if (!key) throw new Error("MNA_ADMIN_KEY not set");
  const res = await fetch(`${COMMONS}${pathname}`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  const text = await res.text();
  console.log(`${res.status} ${text}`);
  if (!res.ok) process.exit(1);
}

async function main() {
  if (cmd === "post") {
    await send("/api/commons/admin/steward-ledger", {
      act: flag("--act"), ground: flag("--ground"), subject: flag("--subject"), reason: flag("--reason"),
      proposal_id: flag("--proposal"), ends_at: flag("--ends"),
    });
  } else if (cmd === "build") {
    const id = flag("--proposal");
    if (!id) throw new Error("--proposal PRP-nnnn");
    await send(`/api/commons/admin/proposals/${id}/build`, { status: flag("--status"), note: flag("--note"), ref: flag("--ref") });
  } else {
    console.error("usage: steward-ledger.ts post|build … (see the header)");
    process.exit(1);
  }
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
