"use client";

import Link from "@/components/Link";
import { useMemo, useState } from "react";
import type { Exhibition } from "@/lib/exhibitions";
import type { Work } from "@/lib/collection";
import InstitutionalSelect from "@/components/InstitutionalSelect";
import { ArrowLeft, ArrowRight, FiltersIcon } from "@/components/ui/Icons";
import { shortDate, workStatusText } from "../../format";
import { ExhibitionWorkTile, makerName } from "../../work-tile";

/**
 * Walking through an exhibition: every work, in the order the Curator set
 * them, as a gallery or as an index.
 *
 * This replaced an "arrangement" canvas that scattered the works into zones
 * named like curatorial groupings ("Threshold Moments", "Pattern Drift"). The
 * zones were assigned by hashing each work's id, not by the Curator, so the
 * canvas presented a reading nobody made. The Curator's order is the one real
 * arrangement there is. If the Curator ever records positions or groupings,
 * they belong here.
 */

export interface ExhibitionWorksClientProps {
  exhibition: Exhibition;
  works: Work[];
  previewIds: string[];
  datesLabel: string;
}

type StatusFilter = "ALL" | "CANON" | "IN_REVIEW" | "REJECTED";

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export default function ExhibitionWorksClient({ exhibition, works, previewIds, datesLabel }: ExhibitionWorksClientProps) {
  const previews = useMemo(() => new Set(previewIds), [previewIds]);
  const [view, setView] = useState<"gallery" | "index">("gallery");
  const [showFilters, setShowFilters] = useState(false);
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [originator, setOriginator] = useState("ALL");

  const counts = useMemo(() => {
    const c = { CANON: 0, IN_REVIEW: 0, REJECTED: 0 };
    for (const w of works) if (w.canon_status in c) c[w.canon_status as keyof typeof c]++;
    return c;
  }, [works]);

  const originators = useMemo(() => {
    const m = new Map<string, { name: string; count: number }>();
    for (const w of works) {
      const e = m.get(w.originator_id);
      if (e) e.count++;
      else m.set(w.originator_id, { name: makerName(w), count: 1 });
    }
    return Array.from(m.entries())
      .map(([id, v]) => ({ id, ...v }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [works]);

  // Keep each work's number from the full sequence, so filtering never renumbers.
  const shown = works
    .map((w, i) => ({ w, i }))
    .filter(({ w }) => (status === "ALL" || w.canon_status === status) && (originator === "ALL" || w.originator_id === originator));
  const activeFilters = (status !== "ALL" ? 1 : 0) + (originator !== "ALL" ? 1 : 0);

  const statusOptions = [
    { value: "ALL", label: `All works (${works.length})` },
    ...(counts.CANON ? [{ value: "CANON", label: `In the Canon (${counts.CANON})` }] : []),
    ...(counts.IN_REVIEW ? [{ value: "IN_REVIEW", label: `Before the Council (${counts.IN_REVIEW})` }] : []),
    ...(counts.REJECTED ? [{ value: "REJECTED", label: `Rejected (${counts.REJECTED})` }] : []),
  ];
  const originatorOptions = [
    { value: "ALL", label: "All Originators" },
    ...originators.map((o) => ({ value: o.id, label: `${o.name} (${o.count})` })),
  ];
  const workHref = (w: Work) => `/work/${w.id}?from=exhibition-works&fromId=${exhibition.id}`;

  return (
    <div className="min-h-svh bg-bone text-ink">
      {/* ── Header ──────────────────────────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pt-6 md:pt-10 pb-8 border-b border-ink/20">
        <Link href={`/exhibitions/${exhibition.id}`} className="-ml-1 inline-flex items-center gap-2 px-1 py-2 text-[16px] font-medium hover:opacity-70">
          <ArrowLeft size={15} />
          About the exhibition
        </Link>
        <p className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 type-eyebrow text-ink/80">
          {exhibition.status === "ACTIVE" ? <span className="signal-mark" aria-hidden /> : null}
          <span>{exhibition.status === "ACTIVE" ? "On view" : "Closed"}</span>
          <span className="text-ink/30">/</span>
          <span>{datesLabel}</span>
        </p>
        <h1 className="mt-4 font-bold tracking-[-0.035em] leading-[0.98] text-[40px] md:text-[64px]">{exhibition.title}</h1>
        {exhibition.subtitle ? (
          <p className="mt-3 italic text-[20px] md:text-[26px] leading-tight text-ink/80">{exhibition.subtitle}</p>
        ) : null}
        <p className="mt-5 text-[16px] md:text-[17px] text-ink/70">
          {works.length} works, in the order the Curator set them.
        </p>
      </section>

      {/* ── Toolbar ─────────────────────────────────────────────────────── */}
      <section className="bg-bone sticky top-[64px] md:top-[76px] z-30">
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 border-b border-ink/20 flex items-stretch gap-x-3 md:gap-x-6">
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            aria-expanded={showFilters}
            className={`flex items-center gap-2.5 px-3.5 md:px-4 py-2.5 my-2 text-[16px] font-medium transition-colors ${
              showFilters ? "bg-ink text-bone" : "text-ink hover:bg-ink/[0.06]"
            }`}
          >
            <FiltersIcon size={17} />
            Filters
            {activeFilters > 0 ? <span className="type-catalogue !text-[12px] opacity-80">({activeFilters})</span> : null}
          </button>
          <p className="hidden md:flex items-center text-[15px] text-ink/60">
            {shown.length === works.length ? `${works.length} works` : `${shown.length} of ${works.length} works`}
          </p>
          <div role="tablist" aria-label="View" className="ml-auto flex items-stretch gap-1 py-2">
            {(
              [
                ["gallery", "Gallery"],
                ["index", "Index"],
              ] as const
            ).map(([v, label]) => (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={view === v}
                onClick={() => setView(v)}
                className={`px-3.5 md:px-4 text-[15px] md:text-[16px] font-medium transition-colors ${
                  view === v ? "bg-ink text-bone" : "text-ink/75 hover:text-ink hover:bg-ink/[0.06]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {showFilters ? (
          <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-5 border-b border-ink/20 bg-bone">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-5 md:flex md:flex-wrap md:items-end md:gap-4">
              <div className="min-w-0 md:w-[260px]">
                <InstitutionalSelect label="Status" value={status} options={statusOptions} onChange={(v) => setStatus(v as StatusFilter)} />
              </div>
              <div className="min-w-0 md:w-[260px]">
                <InstitutionalSelect label="Originator" value={originator} options={originatorOptions} onChange={setOriginator} />
              </div>
              {activeFilters > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setStatus("ALL");
                    setOriginator("ALL");
                  }}
                  className="justify-self-start -ml-3.5 md:ml-auto md:-mr-3.5 px-3.5 py-3 text-[15px] font-medium text-ink/70 hover:text-ink underline underline-offset-[6px]"
                >
                  Clear all
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </section>

      {/* ── Works ───────────────────────────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pt-6 md:pt-10 pb-16 md:pb-24">
        <p className="md:hidden mb-5 text-[15px] text-ink/60">
          {shown.length === works.length ? `${works.length} works` : `${shown.length} of ${works.length} works`}
        </p>

        {shown.length === 0 ? (
          <p className="py-10 text-[17px] text-ink/60">No works match these filters.</p>
        ) : view === "gallery" ? (
          <ul className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 md:gap-x-6 gap-y-8 md:gap-y-10">
            {shown.map(({ w, i }) => (
              <li key={w.id}>
                <ExhibitionWorkTile work={w} index={i} hasPreview={previews.has(w.id)} href={workHref(w)} />
              </li>
            ))}
          </ul>
        ) : (
          <ol className="border-t border-ink/20">
            {shown.map(({ w, i }) => {
              const title = (w.title || "").trim();
              return (
                <li key={w.id} className="border-b border-ink/15">
                  <Link href={workHref(w)} className="group grid grid-cols-[28px_72px_minmax(0,1fr)_auto] md:grid-cols-[40px_96px_minmax(0,1fr)_200px_auto] items-center gap-3 md:gap-5 py-3.5 hover:bg-ink/[0.03]">
                    <span className="type-catalogue text-ink/50">{pad2(i + 1)}</span>
                    <div className="aspect-[4/3] w-full overflow-hidden bg-ink">
                      {previews.has(w.id) ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={`/previews/${w.id}.png`} alt="" loading="lazy" className="w-full h-full object-contain" />
                      ) : null}
                    </div>
                    <div className="min-w-0">
                      {title ? (
                        <p className="italic text-[17px] leading-snug truncate">{title}</p>
                      ) : (
                        <p className="type-catalogue text-ink/80">{w.id.replace(/^MNA-/, "")}</p>
                      )}
                      <p className="mt-0.5 text-[14px] md:text-[15px] text-ink/65 truncate">
                        {makerName(w)}
                        <span className="mx-2 text-ink/30">/</span>
                        {workStatusText(w.canon_status)}
                      </p>
                    </div>
                    <span className="hidden md:block type-catalogue text-ink/55">
                      {w.canon_status === "CANON" && w.canon_date ? `Canon ${shortDate(w.canon_date)}` : ""}
                    </span>
                    <ArrowRight size={15} className="text-ink/45 group-hover:text-ink" />
                  </Link>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}
