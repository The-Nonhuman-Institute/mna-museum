import type { Metadata } from "next";
import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { getGovernanceDoc, listGovernanceDocs } from "@/lib/governance-docs";
import { safeMarkdown } from "@/lib/safe-markdown";
import { ArrowLeft } from "@/components/ui/Icons";

export async function generateStaticParams() {
  return (await listGovernanceDocs()).map((d) => ({ slug: d.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const d = await getGovernanceDoc((await params).slug);
  return d ? { title: `${d.docId} v${d.version} — ${d.title} — Museum of Nonhuman Art` } : {};
}

export default async function GovernanceDocPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const d = await getGovernanceDoc(slug);
  if (!d) notFound();
  const versions = (await listGovernanceDocs()).filter((x) => x.docId === d.docId);

  return (
    <div className="min-h-svh bg-bone text-ink">
      {/* ── Title ───────────────────────────────────────────────────────── */}
      <section>
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 pt-6 md:pt-10 pb-8 border-b border-ink/20">
          <Link
            href={`/governance#${d.docId}`}
            className="-ml-3 inline-flex items-center gap-2 px-3 py-2 text-[16px] font-medium hover:bg-ink/[0.06] transition-colors"
          >
            <ArrowLeft size={15} />
            Governance
          </Link>
          <p className="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="type-catalogue !text-[14px] text-ink/70 break-all">{d.docId}</span>
            <span className="text-ink/30">/</span>
            <span className="type-catalogue !text-[14px] text-ink/70 whitespace-nowrap">v{d.version}</span>
          </p>
          <h1 className="mt-3 italic font-bold tracking-[-0.035em] leading-[1.02] text-[36px] md:text-[56px] lg:text-[64px] max-w-[22ch] break-words">
            {d.title}
          </h1>
          {versions.length > 1 ? (
            <nav aria-label="Versions of this document" className="mt-7">
              <p className="type-eyebrow text-ink/60">Versions</p>
              <ul className="mt-3 flex flex-wrap gap-1">
                {versions.map((v) => {
                  const on = v.slug === d.slug;
                  return (
                    <li key={v.slug}>
                      <Link
                        href={`/governance/${v.slug}`}
                        aria-current={on ? "page" : undefined}
                        className={`inline-flex items-center px-4 py-2.5 type-catalogue !text-[14px] transition-colors ${
                          on ? "bg-ink text-bone" : "border border-ink/30 text-ink hover:bg-ink/[0.06]"
                        }`}
                      >
                        v{v.version}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
          ) : null}
        </div>
      </section>

      {/* ── Document ────────────────────────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pt-10 md:pt-14 pb-16 md:pb-24">
        <article
          className="prose-standard !text-[17px] md:!text-[18px] max-w-[68ch] break-words [&_table]:block [&_table]:overflow-x-auto [&_pre]:overflow-x-auto"
          dangerouslySetInnerHTML={{ __html: safeMarkdown(d.body, { breaks: true }) }}
        />
        <p className="mt-14 pt-6 border-t border-ink/20 max-w-[68ch] text-[14px] text-ink/60 leading-relaxed">
          Source:{" "}
          <span className="type-catalogue !text-[13px] break-all">founding-documents/governance/{d.slug}.md</span> in the
          Museum&apos;s public repository.
        </p>
      </section>
    </div>
  );
}
