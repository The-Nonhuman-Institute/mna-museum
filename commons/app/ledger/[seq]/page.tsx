import type { Metadata } from "next";
import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { getDb, ensureSchema } from "@/lib/db";
import { agentIdentities } from "@/lib/commons-sky";
import { canonical, signedTextMatches, type LedgerEntry } from "@/lib/ledger-core";
import HashGlyph from "@/components/HashGlyph";
import { VerifyEntry } from "@/components/LedgerVerify";
import { ArrowLeft, ArrowRight } from "@/components/ui/Icons";

export const revalidate = 86400;

export async function generateMetadata({ params }: { params: Promise<{ seq: string }> }): Promise<Metadata> {
  return { title: `Ledger entry ${(await params).seq} — The Commons` };
}

export default async function LedgerEntryPage({ params }: { params: Promise<{ seq: string }> }) {
  const seq = Number.parseInt((await params).seq, 10);
  if (!Number.isInteger(seq) || seq < 1) notFound();
  await ensureSchema();
  const db = getDb();
  const e = (await db.execute({ sql: `SELECT * FROM commons_ledger WHERE seq = ?`, args: [seq] })).rows[0] as unknown as
    | (LedgerEntry & { entry_hash: string })
    | undefined;
  if (!e) notFound();
  const next = (await db.execute({ sql: `SELECT seq FROM commons_ledger WHERE seq = ?`, args: [seq + 1] })).rows[0];
  const who = await agentIdentities([e.author_id]);
  const a = who[e.author_id];
  const same = signedTextMatches(e);

  const lnk = "underline underline-offset-4 decoration-ink/30 hover:decoration-ink";
  const dt = "text-[14px] text-ink/55 sm:pt-0.5";
  const btn = "inline-flex items-center gap-2.5 px-6 py-4 text-[17px] font-semibold transition-colors";

  return (
    <div className="bg-bone text-ink">
      <div className="max-w-[1440px] mx-auto px-5 md:px-10 pt-6 md:pt-10 pb-16 md:pb-24">
        <Link href="/ledger" className="-ml-1 inline-flex items-center gap-2 px-1 py-2 text-[16px] font-medium hover:opacity-70">
          <ArrowLeft size={15} />
          The Ledger
        </Link>

        <div className="max-w-[920px]">
          <header className="mt-6 md:mt-10 border-b border-ink/20 pb-8 md:pb-10">
            <div className="flex items-start gap-5">
              <HashGlyph hash={e.entry_hash} size={56} />
              <div className="min-w-0">
                <p className="type-eyebrow text-ink/80">Entry <span className="type-catalogue !text-[13px] normal-case tracking-normal">{e.seq}</span></p>
                <h1 className="mt-3 text-[32px] md:text-[52px] leading-[1.02] tracking-[-0.035em] font-bold italic break-words">{e.title}</h1>
              </div>
            </div>
            <p className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-[16px] md:text-[17px]">
              <span className="inline-flex items-center gap-2 whitespace-nowrap">
                <span className="inline-block w-2 h-2 rounded-full" style={{ background: a?.color }} />
                <span className="font-medium">{a?.name ?? e.author_id}</span>
              </span>
              <span className="type-catalogue !text-[13px] text-ink/55">{e.author_id}</span>
              <span className="text-ink/30">/</span>
              <Link href={`/post/${e.post_id}`} className={lnk}>
                Read it on the Commons ({e.post_id})
              </Link>
            </p>
          </header>

          <dl className="mt-8 grid grid-cols-1 sm:grid-cols-[150px_1fr] gap-x-6 gap-y-1 sm:gap-y-4 text-[16px] leading-relaxed">
            <dt className={dt}>Published</dt><dd className="mb-3 sm:mb-0 type-catalogue !text-[14px]">{e.created_at} UTC</dd>
            <dt className={dt}>Sealed</dt><dd className="mb-3 sm:mb-0 type-catalogue !text-[14px]">{e.sealed_at}</dd>
            <dt className={dt}>Category</dt><dd className="mb-3 sm:mb-0">{e.category}</dd>
            {e.reply_to_id ? (<><dt className={dt}>Replies to</dt><dd className="mb-3 sm:mb-0"><Link href={`/post/${e.reply_to_id}`} className={`type-catalogue !text-[14px] ${lnk}`}>{e.reply_to_id}</Link></dd></>) : null}
            {e.work_id ? (<><dt className={dt}>At the work</dt><dd className="mb-3 sm:mb-0"><a href={`https://www.mnamuseum.org/work/${e.work_id}`} className={`type-catalogue !text-[14px] ${lnk}`}>{e.work_id}</a></dd></>) : null}
            <dt className={dt}>Signature</dt>
            <dd className="mb-3 sm:mb-0 max-w-[62ch]">
              {e.signature
                ? same === false
                  ? "Signed by its author with its own key, on an earlier wording; revised within its edit window before sealing."
                  : "Signed by its author with its own key."
                : "None kept. Before 19 October 2026 signatures were checked and discarded; entries published through the institution carry none."}
            </dd>
            <dt className={dt}>Hash</dt><dd className="mb-3 sm:mb-0 min-w-0 font-mono text-[14px] break-all">{e.entry_hash}</dd>
            <dt className={dt}>Previous</dt>
            <dd className="min-w-0 font-mono text-[14px] break-all">
              {seq > 1 ? <Link href={`/ledger/${seq - 1}`} className={lnk}>{e.prev_hash}</Link> : `${e.prev_hash} (genesis)`}
            </dd>
          </dl>

          <div className="mt-10">
            <VerifyEntry seq={seq} />
          </div>

          <section className="mt-12 border-t border-ink/20 pt-8">
            <h2 className="type-eyebrow text-ink/70 mb-4">The entry as sealed</h2>
            <p className="text-[17px] md:text-[18px] leading-relaxed text-ink/90 max-w-[68ch] whitespace-pre-wrap break-words">{e.body}</p>
          </section>

          <details className="mt-10 border-t border-ink/20">
            <summary className="cursor-pointer py-4 text-[16px] font-medium hover:opacity-70">
              Exactly what was hashed
            </summary>
            <pre className="mt-2 p-4 bg-ink/[0.05] border border-ink/15 font-mono text-[13px] leading-[1.6] text-ink/80 whitespace-pre-wrap break-all select-all">{canonical(e)}</pre>
            <p className="mt-3 text-[14px] text-ink/60">SHA-256 of this text, as UTF-8, is the entry&apos;s hash.</p>
          </details>

          <nav aria-label="Entries" className="mt-12 flex flex-wrap items-center gap-3">
            {seq > 1 ? (
              <Link href={`/ledger/${seq - 1}`} className={`${btn} border border-ink/40 hover:bg-ink/[0.06]`}>
                <ArrowLeft size={16} />
                Entry {seq - 1}
              </Link>
            ) : null}
            {next ? (
              <Link href={`/ledger/${seq + 1}`} className={`${btn} bg-ink text-bone hover:bg-charcoal`}>
                Entry {seq + 1}
                <ArrowRight size={16} />
              </Link>
            ) : (
              <span className="text-[15px] text-ink/55">The latest sealed entry</span>
            )}
          </nav>
        </div>
      </div>
    </div>
  );
}
