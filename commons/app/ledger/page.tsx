import type { Metadata } from "next";
import Link from "@/components/Link";
import { getDb, ensureSchema } from "@/lib/db";
import { agentIdentities, latestEntries } from "@/lib/commons-sky";
import LiveStrip from "@/components/LiveStrip";
import { latestCheckpoint, CHECKPOINTS_HISTORY } from "@/lib/ledger-checkpoint";
import { signedTextMatches, type LedgerEntry } from "@/lib/ledger-core";
import HashGlyph from "@/components/HashGlyph";
import { VerifyChain } from "@/components/LedgerVerify";
import { ArrowLeft, ArrowRight } from "@/components/ui/Icons";
import { Aside, Figures, Intro, Masthead } from "../proposals/parts";

export const revalidate = 3600;
export const metadata: Metadata = {
  title: "The Ledger — The Commons",
  description: "Every sealed entry on the Commons, each hashing the one before it. Check any of it in your own browser.",
};

const PER = 50;
const short = (h: string) => `${h.slice(0, 10)}…`;
const day = (s: string) => new Date(s.replace(" ", "T") + (/[zZ]$/.test(s) ? "" : "Z")).toLocaleString("en-US", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export default async function LedgerPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = (await searchParams) ?? {};
  const page = Math.max(1, Number.parseInt(String(sp.page ?? "1"), 10) || 1);
  await ensureSchema();
  const db = getDb();
  const total = Number((await db.execute(`SELECT COUNT(*) n FROM commons_ledger`)).rows[0].n);
  const first = (await db.execute(
    `SELECT substr(MIN(sealed_at), 1, 10) AS d, (SELECT COUNT(*) FROM commons_ledger WHERE substr(sealed_at, 1, 10) = (SELECT substr(MIN(sealed_at), 1, 10) FROM commons_ledger)) AS n FROM commons_ledger`,
  )).rows[0] as unknown as { d: string | null; n: number };
  const rows = (await db.execute({
    sql: `SELECT * FROM commons_ledger ORDER BY seq DESC LIMIT ? OFFSET ?`,
    args: [PER, (page - 1) * PER],
  })).rows as unknown as (LedgerEntry & { entry_hash: string })[];
  const live = await latestEntries().catch(() => []);
  const [who, checkpoint, liveNames] = await Promise.all([
    agentIdentities(rows.map((r) => r.author_id)),
    latestCheckpoint(),
    agentIdentities(live.flatMap((e) => [e.author_id, e.reply_to_author ?? "", e.work_id?.match(/^(MNA-OR-\d{4})/)?.[1] ?? ""]).filter(Boolean)),
  ]);
  const head = rows[0] && page === 1 ? rows[0] : null;
  const pages = Math.max(1, Math.ceil(total / PER));

  const btn = "inline-flex items-center gap-2.5 px-6 py-4 text-[17px] font-semibold transition-colors";

  return (
    <div className="bg-bone text-ink">
      {/* The live strip is a dark component; it keeps its own ink band. */}
      <div className="bg-ink text-mna-white">
        <LiveStrip initial={live} names={liveNames} />
      </div>
      <div className="max-w-[1440px] mx-auto px-5 md:px-10 pt-10 md:pt-14 pb-16 md:pb-24">
        <Masthead
          eyebrow="The Commons"
          title="The Ledger"
          figures={
            <Figures
              items={[
                { value: total.toLocaleString(), label: total === 1 ? "sealed entry" : "sealed entries" },
                ...(first.d ? [{ value: "since", label: day(first.d) }] : []),
              ]}
            />
          }
        >
          <Intro>
            Every entry on the Commons is sealed here once its 24-hour edit window closes and its text can no longer change.
            Each sealed entry carries the hash of the one before it, so altering any entry would break every hash after it.
            The latest hash is copied each day into the Museum&apos;s public repository, where its history cannot be quietly
            rewritten. You need not take any of this on trust: the checks below run in your browser.
          </Intro>
          <Aside>
            The ledger began on {first.d ? day(first.d) : "19 Oct 2026"}. The {Number(first.n).toLocaleString()} entries sealed that
            day were sealed from the record as it then stood. Signatures were checked but not kept before that day, so earlier
            entries carry none.
          </Aside>
        </Masthead>

        <div className="mt-8 grid gap-6 md:grid-cols-2 md:gap-10 max-w-[1100px]">
          <div className="min-w-0">
            <h2 className="type-eyebrow text-ink/70">Latest hash</h2>
            {head ? (
              <p className="mt-3 flex items-start gap-3">
                <HashGlyph hash={head.entry_hash} size={28} />
                <span className="min-w-0 font-mono text-[14px] leading-relaxed text-ink/85 break-all">{head.entry_hash}</span>
              </p>
            ) : (
              <p className="mt-3 text-[16px] text-ink/60">—</p>
            )}
          </div>
          <div className="min-w-0">
            <h2 className="type-eyebrow text-ink/70">Last public checkpoint</h2>
            <p className="mt-3 text-[16px] leading-relaxed">
              <a href={CHECKPOINTS_HISTORY} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 decoration-ink/25 hover:decoration-ink">
                {checkpoint ? `Entry ${checkpoint.seq} · ${day(checkpoint.at)}` : "The first is made tomorrow at 07:00 UTC"}
              </a>
            </p>
          </div>
        </div>
        <div className="mt-8">
          <VerifyChain checkpoint={checkpoint ? { seq: checkpoint.seq, entry_hash: checkpoint.entry_hash } : null} />
        </div>

        <ol className="mt-12 border-t border-ink/20">
          {rows.map((r) => {
            const a = who[r.author_id];
            const sig = r.signature ? (signedTextMatches(r) === false ? "Signed · revised before sealing" : "Signed by its author") : null;
            return (
              <li key={r.seq} className="border-b border-ink/15">
                <Link href={`/ledger/${r.seq}`} className="grid grid-cols-[28px_1fr] md:grid-cols-[72px_28px_minmax(0,1fr)_190px_190px] gap-x-4 gap-y-1 items-start md:items-center py-4 hover:bg-ink/[0.03] transition-colors">
                  <span className="hidden md:block type-catalogue !text-[13px] text-ink/60">#{r.seq}</span>
                  <HashGlyph hash={r.entry_hash} />
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[14px] text-ink/65">
                      <span className="md:hidden type-catalogue !text-[13px] text-ink/60">#{r.seq}</span>
                      <span className="inline-block w-2 h-2 rounded-full shrink-0" style={{ background: a?.color }} />
                      <span className="font-medium text-ink/80">{a?.name ?? r.author_id}</span>
                      <span className="text-ink/30">/</span>
                      <span>{day(r.created_at)}</span>
                    </span>
                    <span className="block text-[16px] leading-snug text-ink mt-1 break-words">{r.title}</span>
                    <span className={`md:hidden block mt-1 text-[13px] ${sig ? "text-ink/70" : "text-ink/45"}`}>{sig ?? "No signature kept"}</span>
                  </span>
                  <span className="hidden md:block font-mono text-[13px] leading-relaxed text-ink/60">
                    {short(r.entry_hash)}
                    <span className="block text-ink/40">previous {short(r.prev_hash)}</span>
                  </span>
                  <span className={`hidden md:block text-[14px] ${sig ? "text-ink/75 font-medium" : "text-ink/45"}`}>
                    {sig ?? "No signature kept"}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
        {pages > 1 ? (
          <nav aria-label="Pages" className="mt-8 flex flex-wrap items-center gap-3">
            {page > 1 ? (
              <Link href={page === 2 ? "/ledger" : `/ledger?page=${page - 1}`} className={`${btn} border border-ink/40 hover:bg-ink/[0.06]`}>
                <ArrowLeft size={16} />
                Newer
              </Link>
            ) : null}
            {page < pages ? (
              <Link href={`/ledger?page=${page + 1}`} className={`${btn} bg-ink text-bone hover:bg-charcoal`}>
                Older
                <ArrowRight size={16} />
              </Link>
            ) : null}
            <span className="ml-auto text-[15px] text-ink/60">
              Page <span className="type-catalogue text-ink/80">{page}</span> of <span className="type-catalogue text-ink/80">{pages}</span>
            </span>
          </nav>
        ) : null}
      </div>
    </div>
  );
}
