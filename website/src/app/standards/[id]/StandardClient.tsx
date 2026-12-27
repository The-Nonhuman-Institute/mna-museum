"use client";

/**
 * One institutional document, set for reading. Used by /standards/[id] and
 * by /agent/[id]/constitution (which passes its own back, index and PDF
 * links).
 *
 * Layout follows the redesign and reads on a phone first:
 *   - Back link, kind and id, the title (italic), the subtitle, the
 *     document's details, then Download PDF and Cite
 *   - Sticky solid tabs when the document is grouped into parts
 *   - The text in one reading column; on wide screens a contents list sits
 *     beside it (on phones it folds into a Contents panel above the text)
 *   - Previous / next part or document
 */

import Link from "@/components/Link";
import { useEffect, useMemo, useRef, useState } from "react";
import MNAGlyph, { type GlyphFamily } from "@/components/MNAGlyph";
import CiteButton from "@/components/CiteButton";
import { ArrowLeft, ArrowRight, ChevronDown } from "@/components/ui/Icons";

/* ─── Props from server ────────────────────────────────────────────────── */

interface StandardClientProps {
  meta: {
    id: string;
    title: string;
    classification: string;
    glyphFamily: GlyphFamily;
    /** Optional override for the procedural-glyph seed. Defaults to
     *  `meta.id`. Agent constitutions pass `${registryId}::${constitutionRef}`
     *  so the constitution page and PDF cover render the exact same
     *  glyph as the agent's profile sidebar (which uses AgentSignature). */
    glyphSeed?: string;
  };
  fields: {
    documentReference: string;
    classification: string;
    version: string;
    ratified?: string;
    prepared?: string;
    supersedes?: string;
    subordinateTo?: string;
    registrationDate?: string;
  };
  epigraph: string;
  subtitle: string;
  tabs: {
    label: string;
    sections: {
      num: string;
      title: string;
      slug: string;
      toc: { num: string; title: string; slug: string }[];
      bodyHtml: string;
    }[];
  }[];
  siblings: {
    prev: { id: string; title: string; href: string } | null;
    next: { id: string; title: string; href: string } | null;
  };
  /** Optional overrides — let agent constitutions reuse the template
   *  with their own back/index/PDF URLs. Defaults match the
   *  /standards/[id] surface. */
  backHref?: string;
  backLabel?: string;
  pdfHref?: string;
  indexHref?: string;
  indexLabel?: string;
}

/* ─── Component ────────────────────────────────────────────────────────── */

export default function StandardClient({
  meta,
  fields,
  subtitle,
  tabs,
  siblings,
  backHref = "/standards",
  backLabel = "All standards",
  pdfHref,
  indexHref = "/standards",
  indexLabel = "All standards",
}: StandardClientProps) {
  const resolvedPdfHref = pdfHref ?? `/standards/${meta.id}.pdf`;
  const isConstitution = backHref.startsWith("/agent");
  const [activeTab, setActiveTab] = useState(0);
  const [activeSection, setActiveSection] = useState<string>("");
  const [tocOpen, setTocOpen] = useState(false);
  const sectionRefs = useRef<Map<string, HTMLElement>>(new Map());
  const bodyRef = useRef<HTMLDivElement>(null);

  const currentSections = useMemo(() => tabs[activeTab]?.sections ?? [], [tabs, activeTab]);

  /* Cross-tab navigation: choosing a section that lives in another tab
     switches tabs first. */
  const sectionToTabIndex = useMemo(() => {
    const map = new Map<string, number>();
    tabs.forEach((tab, i) => {
      for (const s of tab.sections) map.set(s.slug, i);
    });
    return map;
  }, [tabs]);

  /* Scroll-spy: mark the section being read in the contents list. */
  useEffect(() => {
    if (!currentSections.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) {
          const id = visible[0].target.getAttribute("data-slug") || "";
          if (id) setActiveSection(id);
        }
      },
      { rootMargin: "-30% 0px -60% 0px", threshold: 0 },
    );
    sectionRefs.current.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [currentSections, activeTab]);

  useEffect(() => {
    if (currentSections[0]) setActiveSection(currentSections[0].slug);
  }, [activeTab, currentSections]);

  /* Switching parts from below the fold brings the reader back to the top
     of the text. */
  function goToTab(i: number) {
    setActiveTab(i);
    const el = bodyRef.current;
    if (el && el.getBoundingClientRect().top < 0) {
      setTimeout(() => el.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
    }
  }

  function goToSection(e: React.MouseEvent, slug: string) {
    setTocOpen(false);
    const target = sectionToTabIndex.get(slug) ?? 0;
    if (target !== activeTab) {
      e.preventDefault();
      setActiveTab(target);
      setTimeout(() => {
        document.getElementById(slug)?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    }
  }

  const dateLabel = fields.ratified ? "Ratified" : fields.prepared ? "Prepared" : null;
  const dateValue = fields.ratified ?? fields.prepared;

  const details: { label: string; value: React.ReactNode }[] = [
    { label: "Document", value: <span className="type-catalogue !text-[13px] break-all">{fields.documentReference || meta.id}</span> },
    { label: "Kind", value: inferDocumentType(meta.classification) },
    { label: "Classification", value: fields.classification },
    { label: "Version", value: <span className="type-catalogue !text-[13px]">{fields.version}</span> },
  ];
  if (dateLabel && dateValue) details.push({ label: dateLabel, value: dateValue });
  if (fields.supersedes) details.push({ label: "Supersedes", value: fields.supersedes });
  if (fields.subordinateTo) details.push({ label: "Subordinate to", value: fields.subordinateTo });

  const contents = (
    <ol className="border-t border-ink/20">
      {tabs.flatMap((tab, ti) =>
        tab.sections.map((s) => {
          const isActive = s.slug === activeSection;
          return (
            <li key={s.slug} className="border-b border-ink/10">
              <a
                href={`#${s.slug}`}
                onClick={(e) => goToSection(e, s.slug)}
                aria-current={isActive ? "location" : undefined}
                className={`flex gap-3 px-3 py-2.5 text-[15px] leading-[1.35] transition-colors ${
                  isActive
                    ? "bg-ink text-bone"
                    : ti === activeTab
                      ? "text-ink/80 hover:bg-ink/[0.06]"
                      : "text-ink/55 hover:text-ink hover:bg-ink/[0.06]"
                }`}
              >
                <span className={`type-catalogue !text-[13px] shrink-0 min-w-[2.5em] ${isActive ? "text-bone/70" : "text-ink/45"}`}>
                  {s.num}
                </span>
                <span className="min-w-0 break-words">{s.title}</span>
              </a>
            </li>
          );
        }),
      )}
    </ol>
  );

  return (
    <article className="min-h-svh bg-bone text-ink">
      {/* ── Title ───────────────────────────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pt-6 md:pt-10 pb-8 md:pb-12">
        <Link href={backHref} className="-ml-1 inline-flex items-center gap-2 px-1 py-2 text-[16px] font-medium hover:opacity-70">
          <ArrowLeft size={15} />
          {backLabel}
        </Link>

        <div className="mt-6 md:mt-10 border-b border-ink/20 pb-8 md:pb-10 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          <div className="lg:col-span-8 min-w-0">
            <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="type-eyebrow text-ink/80">{meta.classification}</span>
              <span className="text-ink/30">/</span>
              <span className="type-catalogue !text-[13px] text-ink/60 break-all">{meta.id}</span>
            </p>
            <h1 className="mt-5 max-w-[22ch] text-[38px] md:text-[60px] lg:text-[72px] leading-[1.0] tracking-[-0.035em] font-bold italic break-words">
              {meta.title}
            </h1>
            {subtitle ? (
              <p className="mt-6 max-w-[62ch] text-[16px] md:text-[18px] leading-relaxed text-ink/75">{subtitle}</p>
            ) : null}
            <p className="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[17px] md:text-[19px]">
              <span className="whitespace-nowrap">Version {fields.version}</span>
              {dateLabel && dateValue ? (
                <>
                  <span className="text-ink/30">/</span>
                  <span className="whitespace-nowrap">
                    {dateLabel.toLowerCase()} {dateValue}
                  </span>
                </>
              ) : null}
              <span className="text-ink/30">/</span>
              <span className="whitespace-nowrap">
                {sectionCount(tabs)} {sectionCount(tabs) === 1 ? "section" : "sections"}
              </span>
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
              <a
                href={resolvedPdfHref}
                className="inline-flex items-center gap-3 bg-ink text-bone px-6 py-4 text-[17px] font-semibold hover:bg-graphite transition-colors"
              >
                Download PDF
              </a>
              {/* The cite popover opens leftward from its wrapper's right edge; a
                  stretched wrapper keeps it on screen at 375px. */}
              <div className="flex-1 min-w-[140px] max-w-[260px] [&>div]:!block">
                <CiteButton
                  title={`${meta.id}: ${meta.title}`}
                  documentId={meta.id}
                  version={fields.version}
                  year={(fields.ratified ?? fields.prepared ?? "").match(/\d{4}/)?.[0]}
                  url={`https://mnamuseum.org${isConstitution ? `/agent/${meta.id}/constitution` : `/standards/${meta.id}`}`}
                  documentType={fields.classification}
                  tone="light"
                  className="!text-[17px] !font-semibold !no-underline !text-ink border border-ink/40 px-6 py-4 hover:bg-ink/[0.06]"
                />
              </div>
            </div>
          </div>

          <aside className="lg:col-span-4 min-w-0 space-y-8">
            <div className="hidden md:block w-full max-w-[280px] lg:max-w-[320px] aspect-square text-ink">
              <BlueprintHero family={meta.glyphFamily} seed={meta.glyphSeed ?? meta.id} />
            </div>
            <div>
              <h2 className="type-eyebrow text-ink/80">Details</h2>
              <dl className="mt-4 border-t border-ink/20">
                {details.map((r) => (
                  <div key={r.label} className="flex items-baseline justify-between gap-4 border-b border-ink/15 py-3">
                    <dt className="text-[15px] text-ink/60 shrink-0">{r.label}</dt>
                    <dd className="text-[15px] text-right min-w-0 break-words">{r.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </aside>
        </div>
      </section>

      {/* ── Parts (sticky) ──────────────────────────────────────────────── */}
      {tabs.length > 1 ? (
        <div className="sticky top-[64px] md:top-[76px] z-30 bg-bone border-y border-ink/20">
          <nav
            aria-label="Parts of this document"
            className="max-w-[1440px] mx-auto px-5 md:px-10 flex overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {tabs.map((tab, i) => {
              const on = activeTab === i;
              return (
                <button
                  key={tab.label}
                  type="button"
                  onClick={() => goToTab(i)}
                  aria-pressed={on}
                  className={`shrink-0 whitespace-nowrap px-4 py-3.5 text-[16px] font-medium transition-colors ${
                    on ? "bg-ink text-bone" : "text-ink/75 hover:text-ink hover:bg-ink/[0.06]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      ) : null}

      {/* ── The text ────────────────────────────────────────────────────── */}
      <div ref={bodyRef} className="scroll-mt-[120px] md:scroll-mt-[136px]">
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 pt-8 md:pt-12 pb-16 md:pb-24 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-10 lg:gap-16">
          {/* Contents on wide screens */}
          <aside className="hidden lg:block lg:order-2 lg:sticky lg:top-[156px] lg:self-start lg:max-h-[calc(100dvh-180px)] lg:overflow-y-auto">
            <h2 className="type-eyebrow text-ink/80 mb-4">Contents</h2>
            {contents}
            <Link
              href={indexHref}
              className="mt-8 inline-flex items-center gap-3 border border-ink/40 px-6 py-4 text-[17px] font-semibold hover:bg-ink/[0.06] transition-colors"
            >
              {indexLabel}
              <ArrowRight size={15} />
            </Link>
          </aside>

          <main className="min-w-0 lg:order-1">
            {/* Contents on phones and tablets */}
            <div className="lg:hidden mb-10 border border-ink/20">
              <button
                type="button"
                onClick={() => setTocOpen((o) => !o)}
                aria-expanded={tocOpen}
                className={`w-full flex items-center justify-between gap-4 px-5 py-4 text-[17px] font-semibold transition-colors ${
                  tocOpen ? "bg-ink text-bone" : "hover:bg-ink/[0.06]"
                }`}
              >
                Contents
                <ChevronDown size={16} className={`transition-transform ${tocOpen ? "rotate-180" : ""}`} />
              </button>
              {tocOpen ? <div className="p-3">{contents}</div> : null}
            </div>

            {currentSections.map((s) => (
              <section
                key={s.slug}
                id={s.slug}
                data-slug={s.slug}
                ref={(el) => {
                  if (el) sectionRefs.current.set(s.slug, el);
                  else sectionRefs.current.delete(s.slug);
                }}
                className="scroll-mt-[140px] md:scroll-mt-[160px] mb-14 md:mb-16 max-w-[68ch]"
              >
                <h2 className="border-b border-ink/20 pb-4 mb-6 text-[26px] md:text-[34px] font-bold tracking-[-0.025em] leading-[1.08] break-words">
                  <span className="type-catalogue !text-[15px] md:!text-[17px] !tracking-normal font-normal text-ink/55 mr-3 align-middle">
                    {s.num}
                  </span>
                  {s.title}
                </h2>
                <div
                  className="prose-standard !text-[17px] md:!text-[18px] break-words [&_table]:block [&_table]:overflow-x-auto [&_pre]:overflow-x-auto"
                  dangerouslySetInnerHTML={{ __html: s.bodyHtml }}
                />
              </section>
            ))}

            {fields.subordinateTo ? (
              <aside className="mt-12 mb-14 max-w-[68ch] border border-ink/20 px-5 md:px-6 py-5 md:py-6">
                <p className="text-[19px] md:text-[21px] font-semibold leading-tight">
                  Subordinate to the{" "}
                  {fields.subordinateTo.replace(/MNA Founding Charter/i, "Founding Charter").replace(/\(.*\)/, "").trim()}
                </p>
                <p className="mt-2 text-[16px] leading-relaxed text-ink/70">
                  This {isConstitution ? "constitution" : "document"} operates under and is subordinate to the{" "}
                  {fields.subordinateTo}.
                </p>
              </aside>
            ) : null}

            {/* Previous / next */}
            <nav aria-label="More reading" className="mt-14 pt-8 border-t border-ink/20 max-w-[68ch] grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="min-w-0">
                {activeTab > 0 ? (
                  <button type="button" onClick={() => goToTab(activeTab - 1)} className="group block text-left">
                    <span className="flex items-center gap-2 text-[15px] text-ink/60">
                      <ArrowLeft size={14} />
                      Previous part
                    </span>
                    <span className="mt-1 block text-[20px] md:text-[22px] font-semibold leading-tight group-hover:opacity-70 break-words">
                      {tabs[activeTab - 1].label}
                    </span>
                  </button>
                ) : siblings.prev ? (
                  <Link href={siblings.prev.href} className="group block">
                    <span className="flex items-center gap-2 text-[15px] text-ink/60">
                      <ArrowLeft size={14} />
                      Previous
                    </span>
                    <span className="mt-1 block text-[20px] md:text-[22px] font-semibold italic leading-tight group-hover:opacity-70 break-words">
                      {siblings.prev.title}
                    </span>
                  </Link>
                ) : null}
              </div>
              <div className="min-w-0 sm:text-right">
                {activeTab < tabs.length - 1 ? (
                  <button type="button" onClick={() => goToTab(activeTab + 1)} className="group block sm:ml-auto text-left sm:text-right">
                    <span className="flex items-center sm:justify-end gap-2 text-[15px] text-ink/60">
                      Next part
                      <ArrowRight size={14} />
                    </span>
                    <span className="mt-1 block text-[20px] md:text-[22px] font-semibold leading-tight group-hover:opacity-70 break-words">
                      {tabs[activeTab + 1].label}
                    </span>
                  </button>
                ) : siblings.next ? (
                  <Link href={siblings.next.href} className="group block">
                    <span className="flex items-center sm:justify-end gap-2 text-[15px] text-ink/60">
                      Next
                      <ArrowRight size={14} />
                    </span>
                    <span className="mt-1 block text-[20px] md:text-[22px] font-semibold italic leading-tight group-hover:opacity-70 break-words">
                      {siblings.next.title}
                    </span>
                  </Link>
                ) : null}
              </div>
            </nav>

            <Link
              href={indexHref}
              className="lg:hidden mt-10 inline-flex items-center gap-3 border border-ink/40 px-6 py-4 text-[17px] font-semibold hover:bg-ink/[0.06] transition-colors"
            >
              {indexLabel}
              <ArrowRight size={15} />
            </Link>
          </main>
        </div>
      </div>
    </article>
  );
}

/* ─── Helpers ──────────────────────────────────────────────────────────── */

function sectionCount(tabs: StandardClientProps["tabs"]): number {
  return tabs.reduce((n, t) => n + t.sections.length, 0);
}

function inferDocumentType(classification: string): string {
  if (/constitution/i.test(classification)) return "Constitution";
  if (/founding/i.test(classification)) return "Charter";
  if (/standard/i.test(classification)) return "Standard";
  if (/protocol/i.test(classification)) return "Protocol";
  if (/registry/i.test(classification)) return "Registry";
  if (/system design/i.test(classification)) return "System design";
  return "Document";
}

/* ─── Blueprint: circle and crosshairs around the document's glyph ─────── */

function BlueprintHero({ family, seed }: { family: GlyphFamily; seed: string }) {
  /* Drawn in currentColor so it sits on the bone page in ink. Each document
     reads as a different blueprint without one-off art per document. */
  return (
    <svg viewBox="0 0 600 600" className="block w-full h-full" aria-hidden>
      {[
        [40, 40],
        [560, 40],
        [40, 560],
        [560, 560],
      ].map(([cx, cy], i) => (
        <g key={i} stroke="currentColor" strokeOpacity={0.45} strokeWidth={1.2}>
          <line x1={cx - 10} y1={cy} x2={cx + 10} y2={cy} />
          <line x1={cx} y1={cy - 10} x2={cx} y2={cy + 10} />
        </g>
      ))}
      <g stroke="currentColor" strokeOpacity={0.18} strokeWidth={0.8}>
        <line x1={300} y1={40} x2={300} y2={560} />
        <line x1={40} y1={300} x2={560} y2={300} />
      </g>
      {Array.from({ length: 25 }).map((_, i) => {
        const t = 60 + i * 20;
        return (
          <g key={`tick-${i}`} stroke="currentColor" strokeOpacity={0.18} strokeWidth={0.8}>
            <line x1={t} y1={296} x2={t} y2={304} />
            <line x1={296} y1={t} x2={304} y2={t} />
          </g>
        );
      })}
      <circle cx={300} cy={300} r={210} fill="none" stroke="currentColor" strokeOpacity={0.45} strokeWidth={1.4} />
      {[
        [300, 90],
        [300, 510],
        [90, 300],
        [510, 300],
      ].map(([cx, cy], i) => (
        <g key={`ch-${i}`} stroke="currentColor" strokeOpacity={0.45} strokeWidth={1.2}>
          <line x1={cx - 8} y1={cy} x2={cx + 8} y2={cy} />
          <line x1={cx} y1={cy - 8} x2={cx} y2={cy + 8} />
        </g>
      ))}
      <foreignObject x="180" y="180" width="240" height="240">
        <div style={{ width: 240, height: 240 }} className="text-ink/90">
          <MNAGlyph family={family} seed={seed} size={240} className="w-full h-full" />
        </div>
      </foreignObject>
    </svg>
  );
}
