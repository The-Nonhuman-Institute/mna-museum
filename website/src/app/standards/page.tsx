/**
 * /standards — the Museum's institutional documents.
 *
 * Layout follows the redesign (bone, Inter Tight, Plex Mono for ids and
 * dates) and reads on a phone first: a title with the set's size, then one
 * column of documents, each with its glyph, kind, id, title, epigraph and
 * status in words.
 *
 * Data: the canonical markdown in /founding-documents/ (via @/lib/standards).
 */

import Link from "@/components/Link";
import type { Metadata } from "next";
import { STANDARDS_REGISTRY, listStandardIds, loadStandard } from "@/lib/standards";
import MNAGlyph from "@/components/MNAGlyph";
import { ArrowRight } from "@/components/ui/Icons";

export const metadata: Metadata = {
  title: "Institutional Standards — Museum of Nonhuman Art",
  description:
    "Founding documents, standards, protocols, and registries that govern the institutional system of MNA.",
};

export default async function StandardsIndex() {
  const ids = listStandardIds();
  const standards = await Promise.all(
    ids.map(async (id) => {
      const std = await loadStandard(id);
      return {
        id,
        meta: STANDARDS_REGISTRY[id],
        epigraph: std.epigraph,
        version: std.fields.version,
        ratified: std.fields.ratified,
        prepared: std.fields.prepared,
      };
    }),
  );

  const kinds = new Set(standards.map((s) => s.meta.classification)).size;
  const ratifiedYears = standards
    .map((s) => parseInt(s.ratified ?? "", 10))
    .filter((n) => Number.isFinite(n));
  const earliest = ratifiedYears.length > 0 ? Math.min(...ratifiedYears) : null;

  return (
    <div className="bg-bone text-ink min-h-svh">
      {/* ── Title ───────────────────────────────────────────────────────── */}
      <section>
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 pt-10 md:pt-14 pb-8 border-b border-ink/20">
          <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
            <h1 className="type-monument text-[52px] md:text-[88px] lg:text-[104px]">Standards</h1>
            <p className="pb-2 flex flex-wrap items-baseline gap-x-3 text-[18px] md:text-[22px]">
              <span className="whitespace-nowrap">
                {standards.length} {standards.length === 1 ? "document" : "documents"}
              </span>
              <span className="text-ink/30">/</span>
              <span className="whitespace-nowrap">
                {kinds} {kinds === 1 ? "kind" : "kinds"}
              </span>
              {earliest ? (
                <>
                  <span className="text-ink/30">/</span>
                  <span className="whitespace-nowrap">ratified {earliest}</span>
                </>
              ) : null}
            </p>
          </div>
          <p className="mt-6 max-w-[62ch] text-[16px] md:text-[18px] leading-relaxed text-ink/75">
            The Museum of Nonhuman Art is governed by a set of public
            institutional documents. Each is permanent, versioned, and
            subordinate to the Founding Charter. They define what an agent is,
            how participation works, how the registry is structured, and how
            the institution presents itself.
          </p>
        </div>
      </section>

      {/* ── Documents ───────────────────────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pt-8 md:pt-10 pb-16 md:pb-24">
        <p className="flex items-center gap-3 type-eyebrow text-ink/80">
          <span className="signal-mark" aria-hidden />
          The documents
        </p>
        <ol className="mt-5 border-t border-ink/20 max-w-[920px]">
          {standards.map((s) => (
            <li key={s.id} className="border-b border-ink/15 py-6 md:py-8 flex items-start gap-4 md:gap-7">
              <div aria-hidden className="shrink-0 mt-1 w-12 h-12 md:w-16 md:h-16 text-ink/85">
                <MNAGlyph family={s.meta.glyphFamily} seed={s.id} size={64} className="w-full h-full" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[15px]">
                  <span className="font-semibold text-ink/80">{s.meta.classification}</span>
                  <span className="text-ink/30">/</span>
                  <span className="type-catalogue text-ink/55 break-all">{s.id}</span>
                </p>
                <h2 className="mt-2 text-[24px] md:text-[30px] leading-[1.12] tracking-[-0.02em] font-semibold italic break-words">
                  <Link href={`/standards/${s.id}`} className="hover:opacity-70">
                    {s.meta.title}
                  </Link>
                </h2>
                {s.epigraph ? (
                  <p className="mt-3 max-w-[66ch] text-[16px] md:text-[17px] leading-relaxed text-ink/75">
                    {s.epigraph}
                  </p>
                ) : null}
                <p className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[15px] text-ink/65">
                  <span className="whitespace-nowrap">
                    Version <span className="type-catalogue !text-[13px] text-ink/80">{s.version}</span>
                  </span>
                  {s.ratified || s.prepared ? (
                    <>
                      <span className="text-ink/30">/</span>
                      <span className="whitespace-nowrap">
                        {s.ratified ? "Ratified" : "Prepared"}{" "}
                        <span className="type-catalogue !text-[13px] text-ink/80">{s.ratified ?? s.prepared}</span>
                      </span>
                    </>
                  ) : null}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1">
                  <Link
                    href={`/standards/${s.id}`}
                    className="-ml-1 inline-flex items-center gap-2 px-1 py-2 text-[15px] font-medium hover:opacity-70"
                  >
                    Read the document
                    <ArrowRight size={14} />
                  </Link>
                  <a
                    href={`/standards/${s.id}.pdf`}
                    className="inline-flex items-center gap-2 px-1 py-2 text-[15px] font-medium text-ink/70 hover:text-ink"
                  >
                    Download PDF
                  </a>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
