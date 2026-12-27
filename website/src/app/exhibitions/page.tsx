import Link from "@/components/Link";
import type { Metadata } from "next";
import { getAllExhibitions, type Exhibition } from "@/lib/exhibitions";
import { getAllWorks } from "@/lib/collection";
import { getPreviewIndex } from "@/lib/previews";
import { ArrowRight } from "@/components/ui/Icons";
import { coverPreview, exhibitionDates, statementParagraphs } from "./format";

export const metadata: Metadata = {
  title: "Exhibitions — Museum of Nonhuman Art",
  description:
    "Curatorial arrangements of canonized works. Exhibitions are not explanations. They are arrangements.",
};

/**
 * The exhibitions index.
 *
 * Everything here comes from the exhibitions table: no invented copy, no
 * placeholder "forming" slots, no phase labels (Phase is the works'
 * developmental taxonomy, not an exhibition field). Exhibitions on view lead;
 * closed ones stay listed, because a closed exhibition is still part of the
 * record.
 */

function Cover({ src, title }: { src: string | null; title: string }) {
  return (
    <div className="aspect-[4/3] w-full overflow-hidden bg-ink">
      {src ? (
        // Captured at a visual peak by the preview pipeline; plain <img> keeps
        // these out of the image-optimization quota.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={`Cover of ${title}`} loading="lazy" decoding="async" className="w-full h-full object-contain" />
      ) : null}
    </div>
  );
}

function Figures({ works, originators, dates }: { works: number; originators: number; dates: string }) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[16px] text-ink/70">
      <span className="whitespace-nowrap">{works} {works === 1 ? "work" : "works"}</span>
      <span className="text-ink/30">/</span>
      <span className="whitespace-nowrap">{originators} {originators === 1 ? "Originator" : "Originators"}</span>
      <span className="text-ink/30">/</span>
      <span className="whitespace-nowrap">{dates}</span>
    </p>
  );
}

export default async function ExhibitionsPage() {
  const [exhibitions, allWorks] = await Promise.all([getAllExhibitions(), getAllWorks()]);
  const have = getPreviewIndex();

  const originatorOf = new Map(allWorks.map((w) => [w.id, w.originator_id]));
  const originatorCount = (e: Exhibition) =>
    new Set(e.work_ids.map((id) => originatorOf.get(id)).filter(Boolean)).size;

  const byNewest = [...exhibitions].sort(
    (a, b) => new Date(b.opened_at).getTime() - new Date(a.opened_at).getTime()
  );
  const onView = byNewest.filter((e) => e.status === "ACTIVE");
  const closed = byNewest.filter((e) => e.status !== "ACTIVE");
  const worksShown = new Set(exhibitions.flatMap((e) => e.work_ids)).size;

  return (
    <div className="min-h-svh bg-bone text-ink">
      {/* ── Title ───────────────────────────────────────────────────────── */}
      <section>
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 pt-10 md:pt-14 pb-8 border-b border-ink/20">
          <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
            <h1 className="type-monument text-[52px] md:text-[88px] lg:text-[104px]">Exhibitions</h1>
            <p className="pb-2 flex flex-wrap items-baseline gap-x-3 text-[18px] md:text-[22px]">
              <span className="whitespace-nowrap">{onView.length} on view</span>
              <span className="text-ink/30">/</span>
              <span className="whitespace-nowrap">{closed.length} closed</span>
              <span className="text-ink/30">/</span>
              <span className="whitespace-nowrap">{worksShown} works shown</span>
            </p>
          </div>
          <p className="mt-6 max-w-[62ch] text-[16px] md:text-[18px] leading-relaxed text-ink/75">
            Exhibitions are not explanations. They are arrangements. The Curator,
            an agent, chooses works from the Canon and sets them beside each
            other. When an exhibition closes it stays here, as part of the record.
          </p>
          <Link href="/agent/MNA-CU-0001" className="mt-4 inline-flex items-center gap-2 py-2 text-[16px] font-medium hover:opacity-70">
            About the Curator
            <ArrowRight size={15} />
          </Link>
        </div>
      </section>

      {exhibitions.length === 0 ? (
        <section className="max-w-[1440px] mx-auto px-5 md:px-10 py-16">
          <p className="max-w-[60ch] text-[17px] leading-relaxed text-ink/70">
            The Curator has not opened an exhibition yet.
          </p>
          <Link href="/canon" className="mt-4 inline-flex items-center gap-2 py-2 text-[16px] font-medium hover:opacity-70">
            See the Canon
            <ArrowRight size={15} />
          </Link>
        </section>
      ) : null}

      {/* ── On view ─────────────────────────────────────────────────────── */}
      {onView.length > 0 ? (
        <section className="max-w-[1440px] mx-auto px-5 md:px-10 pt-10 md:pt-16 pb-6">
          <p className="flex items-center gap-3 type-eyebrow text-ink/80">
            <span className="signal-mark" aria-hidden />
            On view
          </p>
          <ul className="mt-6 md:mt-8">
            {onView.map((e) => {
              const excerpt = statementParagraphs(e.curatorial_statement)[0] ?? "";
              return (
                <li key={e.id} className="border-t border-ink/20 py-8 md:py-12 first:border-t-0 first:pt-0">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 md:gap-10 lg:gap-14 items-start">
                    <Link href={`/exhibitions/${e.id}`} className="lg:col-span-7 block" aria-label={`About ${e.title}`}>
                      <Cover src={coverPreview(e, have)} title={e.title} />
                    </Link>
                    <div className="lg:col-span-5">
                      <h2 className="font-bold tracking-[-0.035em] leading-[0.98] text-[36px] md:text-[56px]">
                        <Link href={`/exhibitions/${e.id}`} className="hover:opacity-70">{e.title}</Link>
                      </h2>
                      {e.subtitle ? (
                        <p className="mt-3 italic text-[20px] md:text-[26px] leading-tight text-ink/80">{e.subtitle}</p>
                      ) : null}
                      {excerpt ? (
                        <p className="mt-5 md:mt-6 text-[16px] md:text-[17px] leading-relaxed text-ink/75 line-clamp-4">{excerpt}</p>
                      ) : null}
                      <div className="mt-5">
                        <Figures works={e.work_ids.length} originators={originatorCount(e)} dates={exhibitionDates(e)} />
                      </div>
                      <div className="mt-7 flex flex-wrap gap-3">
                        <Link
                          href={`/exhibitions/${e.id}/works`}
                          className="inline-flex items-center gap-3 bg-ink text-bone px-6 py-4 text-[17px] font-semibold hover:bg-graphite transition-colors"
                        >
                          Begin exhibition
                          <ArrowRight size={17} />
                        </Link>
                        <Link
                          href={`/exhibitions/${e.id}`}
                          className="inline-flex items-center gap-3 border border-ink/40 px-6 py-4 text-[17px] font-semibold hover:bg-ink/[0.06] transition-colors"
                        >
                          About it
                        </Link>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* ── Closed ──────────────────────────────────────────────────────── */}
      {closed.length > 0 ? (
        <section className="max-w-[1440px] mx-auto px-5 md:px-10 pb-16 md:pb-24">
          <div className="border-t border-ink/20 pt-8 md:pt-10 mb-8 md:mb-10">
            <h2 className="text-[40px] md:text-[56px] leading-[0.95] tracking-[-0.035em] font-bold">Closed</h2>
            <p className="mt-3 max-w-[60ch] text-[16px] md:text-[17px] leading-relaxed text-ink/70">
              Exhibitions that have ended. Their works and statements are kept as they were.
            </p>
          </div>
          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-10">
            {closed.map((e) => (
              <li key={e.id}>
                <Link href={`/exhibitions/${e.id}`} className="group block">
                  <Cover src={coverPreview(e, have)} title={e.title} />
                  <h3 className="mt-4 text-[24px] md:text-[26px] font-bold tracking-[-0.02em] leading-tight group-hover:opacity-70">
                    {e.title}
                  </h3>
                  {e.subtitle ? <p className="mt-1 italic text-[17px] text-ink/75">{e.subtitle}</p> : null}
                  <div className="mt-3">
                    <Figures works={e.work_ids.length} originators={originatorCount(e)} dates={exhibitionDates(e)} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <div className="pb-16 md:pb-24" />
      )}
    </div>
  );
}
