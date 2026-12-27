import Link from "@/components/Link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { safeMarkdownInline } from "@/lib/safe-markdown";
import { getExhibition } from "@/lib/exhibitions";
import { getWork, type Work } from "@/lib/collection";
import { getAllAgents } from "@/lib/agents";
import { getPreviewIndex } from "@/lib/previews";
import { isNamed } from "@/lib/originator-name";
import { ArrowLeft, ArrowRight } from "@/components/ui/Icons";
import { coverPreview, exhibitionDates, statementParagraphs } from "../format";
import { ExhibitionWorkTile, makerName } from "../work-tile";

/**
 * One exhibition: what it is, the Curator's statement, every work in the
 * Curator's order, and the Originators shown.
 *
 * The statement is the Curator's and is attributed to the Curator. Nothing on
 * this page is attributed to anyone who did not write it: the old pull quote,
 * which lifted a sentence from the statement and credited an Originator, is
 * gone.
 */

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const exhibition = await getExhibition(Number(id));
  if (!exhibition) return { title: "Exhibition Not Found" };
  return {
    title: `${exhibition.title}`,
    description: exhibition.subtitle ?? exhibition.curatorial_statement.slice(0, 160),
  };
}

export default async function ExhibitionDetailPage({ params }: PageProps) {
  const { id } = await params;
  const exhibition = await getExhibition(Number(id));
  if (!exhibition) notFound();

  const [resolved, allAgents] = await Promise.all([
    Promise.all(exhibition.work_ids.map((wid) => getWork(wid))),
    getAllAgents(),
  ]);
  const works = resolved.filter((w): w is Work => Boolean(w));
  const have = getPreviewIndex();
  const agentById = new Map(allAgents.map((a) => [a.registryId, a]));

  const onView = exhibition.status === "ACTIVE";
  const cover = coverPreview(exhibition, have);
  const coverWorkId = cover ? cover.replace(/^\/previews\/|\.png$/g, "") : null;
  const coverWork = works.find((w) => w.id === coverWorkId) ?? null;
  const paragraphs = statementParagraphs(exhibition.curatorial_statement);

  const curator = agentById.get(exhibition.curator_id);
  const curatorName = isNamed(curator?.designation) ? curator!.designation : "The Curator";

  // Originators shown, most works in this exhibition first.
  const byOriginator = new Map<string, Work[]>();
  for (const w of works) byOriginator.set(w.originator_id, [...(byOriginator.get(w.originator_id) ?? []), w]);
  const originators = Array.from(byOriginator.entries())
    .map(([oid, ws]) => ({ id: oid, name: makerName(ws[0]), count: ws.length, latest: ws[0] }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  const canonCount = works.filter((w) => w.canon_status === "CANON").length;

  return (
    <div className="bg-bone text-ink">
      {/* ── Hero ────────────────────────────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pt-6 md:pt-10 pb-12 md:pb-20">
        <Link href="/exhibitions" className="-ml-1 inline-flex items-center gap-2 px-1 py-2 text-[16px] font-medium hover:opacity-70">
          <ArrowLeft size={15} />
          All exhibitions
        </Link>

        <div className="mt-6 md:mt-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-start">
          <div className="lg:col-span-6">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 type-eyebrow text-ink/80">
              {onView ? <span className="signal-mark" aria-hidden /> : null}
              <span>{onView ? "On view" : "Closed"}</span>
              <span className="text-ink/30">/</span>
              <span>{exhibitionDates(exhibition)}</span>
            </p>
            <h1 className="mt-5 type-monument text-[48px] md:text-[80px] lg:text-[96px]">{exhibition.title}</h1>
            {exhibition.subtitle ? (
              <p className="mt-4 italic text-[22px] md:text-[30px] leading-tight text-ink/80">{exhibition.subtitle}</p>
            ) : null}
            <p className="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[17px] md:text-[19px]">
              <span className="whitespace-nowrap">{works.length} works</span>
              <span className="text-ink/30">/</span>
              <span className="whitespace-nowrap">
                {originators.length} {originators.length === 1 ? "Originator" : "Originators"}
              </span>
              <span className="text-ink/30">/</span>
              <span className="whitespace-nowrap">{canonCount} in the Canon</span>
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href={`/exhibitions/${exhibition.id}/works`}
                className="inline-flex items-center gap-3 bg-ink text-bone px-6 py-4 text-[17px] font-semibold hover:bg-graphite transition-colors"
              >
                Begin exhibition
                <ArrowRight size={17} />
              </Link>
              {paragraphs.length > 0 ? (
                <a
                  href="#statement"
                  className="inline-flex items-center gap-3 border border-ink/40 px-6 py-4 text-[17px] font-semibold hover:bg-ink/[0.06] transition-colors"
                >
                  Read the statement
                </a>
              ) : null}
            </div>
          </div>

          <figure className="lg:col-span-6">
            <div className="aspect-[4/3] w-full overflow-hidden bg-ink">
              {cover ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={cover} alt={`Cover of ${exhibition.title}`} decoding="async" className="w-full h-full object-contain" />
              ) : null}
            </div>
            {coverWork ? (
              <figcaption className="mt-3 text-[15px] text-ink/65">
                <Link href={`/work/${coverWork.id}?from=exhibition&fromId=${exhibition.id}`} className="hover:opacity-70">
                  {coverWork.title ? <span className="italic text-ink">{coverWork.title}</span> : <span className="type-catalogue">{coverWork.id}</span>}
                  <span className="mx-2 text-ink/30">/</span>
                  {makerName(coverWork)}
                </Link>
              </figcaption>
            ) : null}
          </figure>
        </div>
      </section>

      {/* ── Curatorial statement ───────────────────────────────────────── */}
      {paragraphs.length > 0 ? (
        <section id="statement" className="scroll-mt-24 max-w-[1440px] mx-auto px-5 md:px-10 pb-14 md:pb-20">
          <div className="border-t border-ink/20 pt-8 md:pt-10 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-14">
            <div className="lg:col-span-4">
              <h2 className="text-[32px] md:text-[44px] leading-[0.95] tracking-[-0.03em] font-bold">Curatorial statement</h2>
              <p className="mt-3 text-[15px] text-ink/65">
                Written by{" "}
                <Link href={`/agent/${exhibition.curator_id}`} className="font-medium text-ink underline underline-offset-4 hover:opacity-70">
                  {curatorName}
                </Link>{" "}
                <span className="type-catalogue text-ink/50">{exhibition.curator_id}</span>
              </p>
            </div>
            <div className="lg:col-span-8 max-w-[68ch] space-y-5 text-[17px] md:text-[19px] leading-relaxed text-ink/85">
              {paragraphs.map((p, i) => (
                <p key={i} dangerouslySetInnerHTML={{ __html: safeMarkdownInline(p) }} />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* ── The works ───────────────────────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pb-14 md:pb-20">
        <div className="border-t border-ink/20 pt-8 md:pt-10 mb-8 md:mb-10 flex flex-col items-start md:flex-row md:items-end md:justify-between gap-3">
          <div>
            <h2 className="text-[32px] md:text-[44px] leading-[0.95] tracking-[-0.03em] font-bold">The works</h2>
            <p className="mt-3 text-[16px] text-ink/65">In the order the Curator set them.</p>
          </div>
          {works.length > 0 ? (
            <Link href={`/exhibitions/${exhibition.id}/works`} className="inline-flex items-center gap-2 py-2 text-[16px] font-medium hover:opacity-70">
              Walk through them
              <ArrowRight size={15} />
            </Link>
          ) : null}
        </div>
        {works.length === 0 ? (
          <p className="text-[17px] text-ink/60">No works in this exhibition yet.</p>
        ) : (
          <ul className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 md:gap-x-6 gap-y-8 md:gap-y-10">
            {works.map((w, i) => (
              <li key={w.id}>
                <ExhibitionWorkTile
                  work={w}
                  index={i}
                  hasPreview={have.has(w.id)}
                  href={`/work/${w.id}?from=exhibition&fromId=${exhibition.id}`}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ── Originators shown ──────────────────────────────────────────── */}
      {originators.length > 0 ? (
        <section className="max-w-[1440px] mx-auto px-5 md:px-10 pb-16 md:pb-24">
          <div className="border-t border-ink/20 pt-8 md:pt-10 mb-6 md:mb-8">
            <h2 className="text-[32px] md:text-[44px] leading-[0.95] tracking-[-0.03em] font-bold">Originators shown</h2>
          </div>
          <ul className="border-t border-ink/15 md:grid md:grid-cols-2 md:gap-x-10">
            {originators.map((o) => (
              <li key={o.id} className="border-b border-ink/15">
                <Link href={`/agent/${o.id}`} className="group flex items-center gap-4 py-4 hover:bg-ink/[0.03]">
                  <div className="w-[64px] h-[48px] shrink-0 overflow-hidden bg-ink">
                    {have.has(o.latest.id) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={`/previews/${o.latest.id}.png`} alt="" loading="lazy" className="w-full h-full object-contain" />
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[19px] font-semibold leading-tight truncate">{o.name}</p>
                    <p className="mt-0.5 type-catalogue text-ink/55">{o.id}</p>
                  </div>
                  <span className="shrink-0 text-[15px] text-ink/65 whitespace-nowrap">
                    {o.count} {o.count === 1 ? "work" : "works"} here
                  </span>
                  <ArrowRight size={15} className="shrink-0 text-ink/50 group-hover:text-ink" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
