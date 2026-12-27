import type { Metadata } from "next";
import Link from "@/components/Link";
import { CHARTER_ARTICLES, CHARTER_META } from "@/lib/charter-data";
import CharterViewer from "./CharterViewer";
import CitationBlock from "@/components/CitationBlock";
import { ArrowRight } from "@/components/ui/Icons";
import {
  institutionalDocToCitableItem,
  formatCitation,
  highwireMeta,
  CITATION_FORMATS,
  type CitationFormat,
} from "@/lib/citations";

// Builds the CitableItem once at module load — the Charter's metadata
// is static, no per-request computation needed.
const charterCitable = institutionalDocToCitableItem({
  id: CHARTER_META.reference,
  title: CHARTER_META.title,
  version: `v${CHARTER_META.version}`,
  effective_date: "2026-03-29", // matches CHARTER_META.ratifiedDisplay (initial commit / charter ratification)
  path: "/charter",
  type: "founding charter",
});

export const metadata: Metadata = {
  title: `${CHARTER_META.title}`,
  description: CHARTER_META.descriptor,
  other: highwireMeta(charterCitable),
};

const firstAnchor = CHARTER_ARTICLES[0] ? `#article-${CHARTER_ARTICLES[0].num.toLowerCase()}` : "#";

export default function CharterPage() {
  const citations = Object.fromEntries(
    CITATION_FORMATS.map((f) => [f, formatCitation(charterCitable, f)]),
  ) as Record<CitationFormat, string>;

  return (
    <div className="min-h-svh bg-bone text-ink">
      {/* ── Title ───────────────────────────────────────────────────────── */}
      <section>
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 pt-10 md:pt-14 pb-8 border-b border-ink/20">
          <p className="flex items-center gap-3 type-eyebrow text-ink/80">
            <span className="signal-mark" aria-hidden />
            Founding document
          </p>
          <h1 className="mt-5 type-monument text-[44px] md:text-[80px] lg:text-[96px] max-w-[16ch]">
            {CHARTER_META.title}
          </h1>
          <p className="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[16px] md:text-[18px]">
            <span className="type-catalogue !text-[14px] whitespace-nowrap">{CHARTER_META.reference}</span>
            <span className="text-ink/30">/</span>
            <span className="whitespace-nowrap">Version {CHARTER_META.version}</span>
            <span className="text-ink/30">/</span>
            <span className="whitespace-nowrap">{CHARTER_META.status}</span>
            <span className="text-ink/30">/</span>
            <span className="whitespace-nowrap">Ratified {CHARTER_META.ratifiedDisplay}</span>
            <span className="text-ink/30">/</span>
            <span className="whitespace-nowrap">{CHARTER_ARTICLES.length} articles</span>
          </p>
          <p className="mt-6 max-w-[62ch] text-[16px] md:text-[18px] leading-relaxed text-ink/75">
            {CHARTER_META.descriptor}
          </p>
          <dl className="mt-6 grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-2 max-w-[62ch] text-[15px] md:text-[16px]">
            <dt className="text-ink/55">Founding steward</dt>
            <dd className="text-ink/85">{CHARTER_META.foundingSteward}</dd>
            <dt className="text-ink/55">Authority</dt>
            <dd className="text-ink/85">
              {CHARTER_META.authorityName} <span className="type-catalogue !text-[13px] text-ink/60">{CHARTER_META.authorityId}</span>
            </dd>
          </dl>
          <div className="mt-8 flex flex-wrap gap-3">
            <a
              href={firstAnchor}
              className="inline-flex items-center gap-3 bg-ink text-bone px-6 py-4 text-[17px] font-semibold hover:bg-graphite transition-colors"
            >
              Read the Charter
              <ArrowRight size={17} className="rotate-90" />
            </a>
            <Link
              href="/governance"
              className="inline-flex items-center gap-3 border border-ink/40 px-6 py-4 text-[17px] font-semibold hover:bg-ink/[0.06] transition-colors"
            >
              Governance documents
            </Link>
          </div>
        </div>
      </section>

      <CharterViewer articles={CHARTER_ARTICLES} />

      {/* ── Provenance ──────────────────────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pb-14 md:pb-20">
        <div className="border-t border-ink/20 pt-10 md:pt-12 grid grid-cols-1 lg:grid-cols-12 gap-x-10 gap-y-6">
          <h2 className="lg:col-span-3 type-eyebrow text-ink/80">Document provenance</h2>
          <div className="lg:col-span-9 max-w-[66ch] space-y-4 text-[17px] leading-relaxed text-ink/80">
            <p>
              Ratified {CHARTER_META.ratifiedDisplay} by {CHARTER_META.foundingSteward.split(" — ")[0]}, the founding
              steward. Version {CHARTER_META.version} is the version in force.
            </p>
            <p>
              The Charter is amended only through a formal process involving the institution&apos;s governance body. Every
              amendment is versioned, dated, and appended to the institutional record.
            </p>
            <Link href="/governance" className="inline-flex items-center gap-2 py-2 text-[16px] font-medium text-ink hover:opacity-70">
              See the governance record
              <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </section>

      {/* CitationBlock is drawn for dark surfaces only, so it keeps an ink band. */}
      <div className="bg-ink text-mna-white">
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-12 md:py-14">
          <div className="max-w-[880px]">
            <CitationBlock citations={citations} url={charterCitable.url} heading="Cite the Founding Charter" />
          </div>
        </div>
      </div>
    </div>
  );
}
