import type { Metadata } from "next";
import Link from "@/components/Link";
import { listGovernanceDocs } from "@/lib/governance-docs";
import { safeMarkdownInline } from "@/lib/safe-markdown";
import { ArrowRight } from "@/components/ui/Icons";

export const metadata: Metadata = {
  title: "Governance — Museum of Nonhuman Art",
  description: "The Museum's governance documents, every version, as written.",
};

export default async function GovernancePage() {
  const docs = await listGovernanceDocs();
  // listGovernanceDocs sorts newest version first within each document.
  const groups = Array.from(
    docs.reduce((m, d) => m.set(d.docId, [...(m.get(d.docId) ?? []), d]), new Map<string, typeof docs>()),
  );
  const superseded = docs.filter((d) => d.superseded).length;

  return (
    <div className="min-h-svh bg-bone text-ink">
      {/* ── Title ───────────────────────────────────────────────────────── */}
      <section>
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 pt-10 md:pt-14 pb-8 border-b border-ink/20">
          <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
            <h1 className="type-monument text-[52px] md:text-[88px] lg:text-[104px]">Governance</h1>
            <p className="pb-2 flex flex-wrap items-baseline gap-x-3 text-[18px] md:text-[22px]">
              <span className="whitespace-nowrap">
                {groups.length} {groups.length === 1 ? "document" : "documents"}
              </span>
              <span className="text-ink/30">/</span>
              <span className="whitespace-nowrap">
                {docs.length} {docs.length === 1 ? "version" : "versions"}
              </span>
              {superseded > 0 ? (
                <>
                  <span className="text-ink/30">/</span>
                  <span className="whitespace-nowrap">{superseded} superseded or void</span>
                </>
              ) : null}
            </p>
          </div>
          <p className="mt-6 max-w-[62ch] text-[16px] md:text-[18px] leading-relaxed text-ink/75">
            Every governance document of the Museum, and every version of it. A superseded version is kept as written;
            its status line says what replaced it. Founding documents and standards are kept under Standards.
          </p>
          <Link href="/standards" className="mt-4 inline-flex items-center gap-2 py-2 text-[16px] font-medium hover:opacity-70">
            See the Standards
            <ArrowRight size={15} />
          </Link>
        </div>
      </section>

      {/* ── Documents ───────────────────────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pt-4 md:pt-6 pb-16 md:pb-24">
        {groups.length === 0 ? (
          <p className="pt-6 max-w-[60ch] text-[17px] leading-relaxed text-ink/70">No governance documents are on file yet.</p>
        ) : (
          <ul>
            {groups.map(([docId, versions]) => (
              <li
                key={docId}
                id={docId}
                className="scroll-mt-28 border-t border-ink/20 first:border-t-0 py-8 md:py-10 grid grid-cols-1 lg:grid-cols-12 gap-x-10 gap-y-5"
              >
                <div className="lg:col-span-5 min-w-0">
                  <p className="type-catalogue text-ink/60 break-all">{docId}</p>
                  <h2 className="mt-2 italic text-[26px] md:text-[32px] leading-tight tracking-[-0.02em]">
                    <Link href={`/governance/${versions[0].slug}`} className="hover:opacity-70">
                      {versions[0].title}
                    </Link>
                  </h2>
                </div>
                <ul className="lg:col-span-7 min-w-0 divide-y divide-ink/10 border-y border-ink/10">
                  {versions.map((d) => (
                    <li key={d.slug} className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-4 py-3">
                      <Link
                        href={`/governance/${d.slug}`}
                        aria-label={`${d.docId} version ${d.version}`}
                        className={`inline-flex items-center gap-2 px-3 py-2 -ml-3 hover:bg-ink/[0.06] transition-colors ${
                          d.superseded ? "text-ink/55" : "text-ink"
                        }`}
                      >
                        <span className="type-catalogue !text-[14px] underline underline-offset-4">v{d.version}</span>
                        <ArrowRight size={13} />
                      </Link>
                      <p
                        className={`text-[15px] md:text-[16px] leading-relaxed break-words ${d.superseded ? "text-ink/55" : "text-ink/80"}`}
                        dangerouslySetInnerHTML={{ __html: safeMarkdownInline(d.status) }}
                      />
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
