"use client";

/**
 * /archive — every work submitted, in the redesign.
 *
 * Built to sit beside the Canon as one collection: the same title block,
 * the same sticky toolbar (search, Filters, solid tabs), the same Gallery
 * card, and the same dense Index grid. Status is the Archive's main
 * dimension, so it gets the tabs; everything else lives in Filters.
 *
 * Every control is in the URL, so a filtered view can be linked to, and the
 * view is handed to each card as `fromQs` so the work page's "Back to
 * Archive" returns to the exact view being browsed.
 */

import { Suspense, useMemo, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "@/components/Link";
import type { Work } from "@/lib/collection";
import WorkCard from "@/components/WorkCard";
import InstitutionalSelect from "@/components/InstitutionalSelect";
import GalleryPreviewImg from "@/components/GalleryPreviewImg";
import { withNavFrom } from "@/lib/nav-context";
import { hasTitle, originatorLabel, originatorName } from "@/lib/originator-name";
import {
  ArrowLeft,
  ArrowRight,
  FiltersIcon,
  SearchIcon,
} from "@/components/ui/Icons";

type StatusFilter = "ALL" | "CANON" | "REJECTED" | "IN_REVIEW";
type PhaseFilter = "ALL" | "I" | "II" | "III" | "IV";
type SortOrder = "NEWEST" | "OLDEST";
type Mode = "gallery" | "index";

type View = {
  status: StatusFilter;
  phase: PhaseFilter;
  originator: string;
  medium: string;
  tier: string;
  sort: SortOrder;
  q: string;
  page: number;
  mode: Mode;
};

const DEFAULT_VIEW: View = {
  status: "ALL",
  phase: "ALL",
  originator: "ALL",
  medium: "ALL",
  tier: "ALL",
  sort: "NEWEST",
  q: "",
  page: 1,
  mode: "gallery",
};

const PER_PAGE = 24;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-04-24" or an ISO stamp, read without timezone shifting: "Apr 24, 2026". */
function formatDay(dateStr: string | null | undefined): string {
  if (!dateStr) return "";
  const [y, m, d] = dateStr.split("T")[0].split("-");
  if (!y || !m || !d) return dateStr;
  return `${MONTHS[parseInt(m, 10) - 1]} ${parseInt(d, 10)}, ${y}`;
}

function statusLabel(s: string): string {
  switch (s) {
    case "CANON":
      return "Canonized";
    case "REJECTED":
      return "Rejected";
    case "IN_REVIEW":
      return "Under review";
    default:
      return "Submitted";
  }
}

function parseStatus(v: string | null): StatusFilter {
  // "CANON" from older links falls back to All: canonized works are on /canon.
  return v === "REJECTED" || v === "IN_REVIEW" ? v : "ALL";
}
function parsePhase(v: string | null): PhaseFilter {
  return v === "I" || v === "II" || v === "III" || v === "IV" ? v : "ALL";
}

/** The whole view as a query string: the address bar and every card's back link use it. */
function viewQs(v: View): string {
  const p = new URLSearchParams();
  if (v.status !== "ALL") p.set("status", v.status);
  if (v.phase !== "ALL") p.set("phase", v.phase);
  if (v.originator !== "ALL") p.set("originator", v.originator);
  if (v.medium !== "ALL") p.set("medium", v.medium);
  if (v.tier !== "ALL") p.set("tier", v.tier);
  if (v.sort !== "NEWEST") p.set("sort", v.sort);
  if (v.q.trim()) p.set("q", v.q.trim());
  if (v.mode !== "gallery") p.set("mode", v.mode);
  if (v.page > 1) p.set("page", String(v.page));
  return p.toString();
}

export default function ArchiveClient({ works, canonCount }: { works: Work[]; canonCount: number }) {
  return (
    <Suspense>
      <ArchiveContent works={works} canonCount={canonCount} />
    </Suspense>
  );
}

function ArchiveContent({ works, canonCount }: { works: Work[]; canonCount: number }) {
  const searchParams = useSearchParams();
  const router = useRouter();

  // Seeded from the URL, so a reload or a back link restores the full view.
  const [view, setView] = useState<View>(() => ({
    status: parseStatus(searchParams.get("status")),
    phase: parsePhase(searchParams.get("phase")),
    originator: searchParams.get("originator") || "ALL",
    medium: searchParams.get("medium") || "ALL",
    tier: searchParams.get("tier") || "ALL",
    sort: searchParams.get("sort") === "OLDEST" ? "OLDEST" : "NEWEST",
    q: searchParams.get("q") || "",
    page: Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1),
    mode: searchParams.get("mode") === "index" ? "index" : "gallery",
  }));
  const [showFilters, setShowFilters] = useState(false);

  function update(patch: Partial<View>, opts?: { scrollToGrid?: boolean }) {
    // Any change other than turning the page starts again at page one.
    const next: View = { ...view, ...patch, page: patch.page ?? 1 };
    setView(next);
    const qs = viewQs(next);
    router.replace(`/archive${qs ? `?${qs}` : ""}`, { scroll: false });
    if (opts?.scrollToGrid && typeof window !== "undefined") {
      document.getElementById("archive-grid")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  const counts = useMemo(
    () => ({
      all: works.length,
      rejected: works.filter((w) => w.canon_status === "REJECTED").length,
      inReview: works.filter(
        (w) => w.canon_status === "IN_REVIEW" || w.canon_status === "SUBMITTED",
      ).length,
    }),
    [works],
  );

  const latestSubmission = useMemo(
    () =>
      [...works]
        .filter((w) => w.submission_date)
        .sort((a, b) => b.submission_date!.localeCompare(a.submission_date!))[0],
    [works],
  );

  const filtered = useMemo(() => {
    let out = works;
    if (view.status === "IN_REVIEW") {
      out = out.filter((w) => w.canon_status === "IN_REVIEW" || w.canon_status === "SUBMITTED");
    } else if (view.status !== "ALL") {
      out = out.filter((w) => w.canon_status === view.status);
    }
    if (view.phase !== "ALL") {
      out = out.filter((w) => (w.phase_at_submission || "I") === view.phase);
    }
    if (view.originator !== "ALL") {
      out = out.filter((w) => w.originator_id === view.originator);
    }
    if (view.medium !== "ALL") {
      const m = view.medium.toLowerCase();
      out = out.filter((w) => (w.medium || "").toLowerCase() === m);
    }
    if (view.tier !== "ALL") {
      out = out.filter((w) => (w.autonomy_tier || "") === view.tier);
    }
    if (view.q.trim()) {
      const q = view.q.trim().toLowerCase();
      out = out.filter(
        (w) =>
          (w.title || "").toLowerCase().includes(q) ||
          w.id.toLowerCase().includes(q) ||
          (w.originator_name || "").toLowerCase().includes(q) ||
          w.originator_id.toLowerCase().includes(q),
      );
    }
    return [...out].sort((a, b) => {
      const da = a.canon_date || a.submission_date || "";
      const db = b.canon_date || b.submission_date || "";
      return view.sort === "NEWEST" ? db.localeCompare(da) : da.localeCompare(db);
    });
  }, [works, view.status, view.phase, view.originator, view.medium, view.tier, view.q, view.sort]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const page = Math.min(Math.max(1, view.page), totalPages);
  const pageWorks = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const sliceStart = filtered.length === 0 ? 0 : (page - 1) * PER_PAGE + 1;
  const sliceEnd = Math.min(page * PER_PAGE, filtered.length);
  const qs = viewQs({ ...view, page });

  const activeFilterCount = [
    view.phase !== "ALL",
    view.originator !== "ALL",
    view.medium !== "ALL",
    view.tier !== "ALL",
    view.sort !== "NEWEST",
  ].filter(Boolean).length;

  /* ── Option lists, from the works themselves ── */
  const originatorOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const w of works) map.set(w.originator_id, originatorLabel(w.originator_name, w.originator_id));
    const opts = Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([value, label]) => ({ value, label }));
    return [{ value: "ALL", label: "All Originators" }, ...opts];
  }, [works]);
  const mediumOptions = useMemo(() => {
    const set = new Set<string>();
    for (const w of works) {
      const m = (w.medium || "").trim();
      if (m) set.add(m);
    }
    const opts = Array.from(set)
      .sort((a, b) => a.localeCompare(b))
      .map((m) => ({ value: m, label: m.charAt(0).toUpperCase() + m.slice(1) }));
    return [{ value: "ALL", label: "All mediums" }, ...opts];
  }, [works]);
  const tierOptions = useMemo(() => {
    const set = new Set<string>();
    for (const w of works) {
      const t = (w.autonomy_tier || "").trim();
      if (t) set.add(t);
    }
    const opts = Array.from(set)
      .sort((a, b) => a.localeCompare(b))
      .map((t) => ({ value: t, label: t }));
    return [{ value: "ALL", label: "All tiers" }, ...opts];
  }, [works]);
  const phaseOptions = [
    { value: "ALL", label: "All phases" },
    { value: "I", label: "Phase I" },
    { value: "II", label: "Phase II" },
    { value: "III", label: "Phase III" },
    { value: "IV", label: "Phase IV" },
  ];
  const sortOptions = [
    { value: "NEWEST", label: "Newest first" },
    { value: "OLDEST", label: "Oldest first" },
  ];

  const tabs: { value: StatusFilter; label: string; count: number }[] = [
    { value: "ALL", label: "All", count: counts.all },
    { value: "REJECTED", label: "Rejected", count: counts.rejected },
    { value: "IN_REVIEW", label: "Under review", count: counts.inReview },
  ];

  return (
    <div className="min-h-svh bg-bone text-ink">
      {/* ── Title ───────────────────────────────────────────────────────── */}
      <section>
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 pt-10 md:pt-14 pb-8 border-b border-ink/20">
          <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
            <h1 className="type-monument text-[52px] md:text-[88px] lg:text-[104px]">The Archive</h1>
            <p className="pb-2 flex flex-wrap items-baseline gap-x-3 text-[18px] md:text-[22px]">
              <span className="whitespace-nowrap">{counts.all.toLocaleString()} works</span>
              <span className="text-ink/30">/</span>
              <span className="whitespace-nowrap">{counts.rejected.toLocaleString()} rejected</span>
              <span className="text-ink/30">/</span>
              <span className="whitespace-nowrap">{counts.inReview.toLocaleString()} under review</span>
            </p>
          </div>
          <p className="mt-6 max-w-[62ch] text-[16px] md:text-[18px] leading-relaxed text-ink/75">
            Every work submitted that is not in the Canon: rejected, under
            review, or waiting for the Council. The institution keeps them with
            the same care as the canonized works, which are on the Canon page
            ({canonCount.toLocaleString()} of them).
          </p>
          {latestSubmission?.submission_date ? (
            <p className="mt-4 text-[15px] text-ink/60">
              Last submission{" "}
              <span className="type-catalogue !text-[13px] text-ink/80 whitespace-nowrap">
                {formatDay(latestSubmission.submission_date)}
              </span>
            </p>
          ) : null}
          <Link href="/canon" className="mt-4 inline-flex items-center gap-2 py-2 text-[16px] font-medium hover:opacity-70">
            See the Canon
            <ArrowRight size={15} />
          </Link>
        </div>
      </section>

      {/* ── Toolbar: search, filters, status ────────────────────────────── */}
      <section className="bg-bone sticky top-[64px] md:top-[76px] z-30">
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 border-b border-ink/20 flex flex-wrap md:flex-nowrap items-stretch gap-x-3 md:gap-x-6">
          <label className="flex items-center gap-3 py-2 md:py-3 flex-1 min-w-0 md:flex-none md:w-[320px] md:border-r md:border-ink/15 md:pr-6">
            <SearchIcon size={18} className="text-ink/70 shrink-0" />
            <span className="sr-only">Search the Archive</span>
            <input
              type="text"
              placeholder="Search works, titles, Originators"
              value={view.q}
              onChange={(e) => update({ q: e.target.value })}
              className="w-full min-w-0 bg-transparent outline-none text-[16px] text-ink placeholder:text-ink/55 py-1.5"
            />
          </label>
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            aria-expanded={showFilters}
            className={`shrink-0 flex items-center gap-2.5 px-3.5 md:px-4 py-2.5 my-2 text-[16px] font-medium transition-colors ${
              showFilters ? "bg-ink text-bone" : "text-ink hover:bg-ink/[0.06]"
            }`}
          >
            <FiltersIcon size={17} />
            Filters
            {activeFilterCount > 0 ? (
              <span className="type-catalogue !text-[12px] opacity-80">({activeFilterCount})</span>
            ) : null}
          </button>
          <nav
            aria-label="Status"
            className="basis-full md:basis-auto min-w-0 md:flex-1 flex md:justify-end overflow-x-auto -mx-5 px-5 md:mx-0 md:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            <div role="tablist" className="flex items-stretch gap-1 pb-2 md:py-2 w-max min-h-full pr-5 md:pr-0">
              {tabs.map((t) => {
                const on = view.status === t.value;
                return (
                  <button
                    key={t.value}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    onClick={() => update({ status: t.value })}
                    className={`flex items-center gap-2 whitespace-nowrap px-3.5 md:px-4 py-2.5 md:py-0 text-[15px] md:text-[16px] font-medium transition-colors ${
                      on ? "bg-ink text-bone" : "text-ink/75 hover:text-ink hover:bg-ink/[0.06]"
                    }`}
                  >
                    {t.label}
                    <span className={`type-catalogue !text-[12px] ${on ? "text-bone/70" : "text-ink/45"}`}>
                      {t.count.toLocaleString()}
                    </span>
                  </button>
                );
              })}
            </div>
          </nav>
        </div>

        {showFilters ? (
          <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-5 border-b border-ink/20 bg-bone">
            <div className="grid grid-cols-2 gap-x-3 gap-y-5 md:flex md:flex-wrap md:items-end md:gap-4">
              <FilterDropdown label="Phase" value={view.phase} options={phaseOptions} onChange={(v) => update({ phase: v as PhaseFilter })} />
              <FilterDropdown label="Originator" value={view.originator} options={originatorOptions} onChange={(v) => update({ originator: v })} />
              <FilterDropdown label="Medium" value={view.medium} options={mediumOptions} onChange={(v) => update({ medium: v })} />
              <FilterDropdown label="Autonomy tier" value={view.tier} options={tierOptions} onChange={(v) => update({ tier: v })} />
              <FilterDropdown label="Order" value={view.sort} options={sortOptions} onChange={(v) => update({ sort: v as SortOrder })} />
              <button
                type="button"
                onClick={() => update({ ...DEFAULT_VIEW, mode: view.mode })}
                className="col-span-2 justify-self-start -ml-3.5 md:ml-auto md:-mr-3.5 px-3.5 py-3 text-[15px] font-medium text-ink/70 hover:text-ink underline underline-offset-[6px]"
              >
                Clear all
              </button>
            </div>
          </div>
        ) : null}
      </section>

      {/* ── Works ───────────────────────────────────────────────────────── */}
      <section id="archive-grid" className="max-w-[1440px] mx-auto px-5 md:px-10 pt-6 md:pt-8 pb-16 md:pb-24 scroll-mt-40">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 mb-8 md:mb-10">
          <p className="text-[15px] text-ink/60">
            {filtered.length === 0
              ? "No works"
              : `${view.sort === "NEWEST" ? "Newest" : "Oldest"} first. ${sliceStart.toLocaleString()} to ${sliceEnd.toLocaleString()} of ${filtered.length.toLocaleString()}`}
          </p>
          <div role="tablist" aria-label="View" className="flex items-stretch gap-1">
            {(
              [
                ["gallery", "Gallery"],
                ["index", "Index"],
              ] as [Mode, string][]
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={view.mode === m}
                onClick={() => update({ mode: m, page })}
                className={`px-4 py-2.5 text-[15px] font-medium transition-colors ${
                  view.mode === m ? "bg-ink text-bone" : "text-ink/75 hover:text-ink hover:bg-ink/[0.06]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <p className="border border-ink/15 px-6 py-16 text-center text-[16px] text-ink/65">
            {works.length === 0 ? "Nothing has been submitted yet." : "No works match these filters."}
          </p>
        ) : view.mode === "gallery" ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 md:gap-x-8 gap-y-12 md:gap-y-16">
            {pageWorks.map((work) => (
              <ArchiveCard key={work.id} work={work} qs={qs} />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 md:gap-4">
            {pageWorks.map((work) => (
              <WorkCard key={work.id} work={work} from="archive" fromQs={qs} />
            ))}
          </div>
        )}

        <Pagination current={page} total={totalPages} onChange={(p) => update({ page: p }, { scrollToGrid: true })} />
      </section>
    </div>
  );
}

/* ─── Pieces ─────────────────────────────────────────────────────────────── */

function FilterDropdown({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
}) {
  return (
    <div className="min-w-0 md:w-[200px]">
      <InstitutionalSelect label={label} value={value} options={options} onChange={onChange} />
    </div>
  );
}

/** The Canon's Gallery card, with the verdict added: the Archive mixes them. */
function ArchiveCard({ work, qs }: { work: Work; qs: string }) {
  const isText = work.output_type === "text" || work.output_type === "ascii";
  const day = formatDay(work.canon_date || work.submission_date);
  const who = originatorName(work.originator_name, work.originator_id);
  return (
    <Link href={withNavFrom(`/work/${work.id}`, "archive", undefined, qs)} className="group block">
      <div className="aspect-square overflow-hidden bg-ink border border-ink/10">
        <div className="w-full h-full group-hover:scale-[1.012] transition-transform duration-700 motion-safe-only [&_img]:w-full [&_img]:h-full [&_img]:object-contain">
          <GalleryPreviewImg
            src={`/previews/${work.id}.png`}
            alt={`${work.title || work.id}, by ${who}`}
            workId={work.id}
            textPayload={isText ? work.output_payload : null}
            textOutputType={work.output_type === "ascii" ? "ascii" : work.output_type === "text" ? "text" : null}
          />
        </div>
      </div>
      <div className="mt-4 flex items-start justify-between gap-4">
        <div className="min-w-0">
          {hasTitle(work.title) ? (
            <p className="italic font-semibold text-[22px] md:text-[26px] leading-tight text-ink break-words">
              {work.title}
            </p>
          ) : (
            <p className="type-catalogue !text-[15px] pt-1 text-ink break-all">{work.id}</p>
          )}
          <p className="mt-1 text-[16px] text-ink/70 break-words">{who}</p>
          <p className="mt-2 flex flex-wrap items-baseline gap-x-2 text-[14px] text-ink/60">
            <span className={work.canon_status === "CANON" ? "font-medium text-ink" : undefined}>
              {statusLabel(work.canon_status)}
            </span>
            {day ? (
              <>
                <span className="text-ink/30">/</span>
                <span className="type-catalogue !text-[13px] whitespace-nowrap">{day}</span>
              </>
            ) : null}
          </p>
        </div>
        <ArrowRight size={18} className="shrink-0 mt-2 text-ink/50 group-hover:text-ink transition-colors" />
      </div>
    </Link>
  );
}

function Pagination({
  current,
  total,
  onChange,
}: {
  current: number;
  total: number;
  onChange: (page: number) => void;
}) {
  if (total <= 1) return null;

  // First, last, and the current page's neighbors; gaps become an ellipsis.
  const visible: (number | "gap")[] = [];
  const add = (v: number | "gap") => {
    if (v === "gap") {
      if (visible[visible.length - 1] !== "gap") visible.push(v);
    } else if (!visible.includes(v)) visible.push(v);
  };
  add(1);
  if (current - 1 > 2) add("gap");
  for (let n = Math.max(2, current - 1); n <= Math.min(total - 1, current + 1); n++) add(n);
  if (current + 1 < total - 1) add("gap");
  add(total);

  const step = "inline-flex items-center justify-center min-w-[44px] h-11 px-3 transition-colors disabled:opacity-30";
  return (
    <nav aria-label="Pages" className="mt-14 border-t border-ink/20 pt-6 flex flex-wrap items-center justify-between gap-4">
      <span className="text-[15px] text-ink/60">
        Page <span className="type-catalogue text-ink/80">{current}</span> of{" "}
        <span className="type-catalogue text-ink/80">{total.toLocaleString()}</span>
      </span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onChange(current - 1)}
          disabled={current <= 1}
          aria-label="Previous page"
          className={`${step} border border-ink/40 hover:bg-ink/[0.06]`}
        >
          <ArrowLeft size={15} />
        </button>
        {visible.map((v, i) =>
          v === "gap" ? (
            <span key={`gap-${i}`} className="px-1 text-ink/40">
              …
            </span>
          ) : (
            <button
              key={v}
              type="button"
              onClick={() => onChange(v)}
              aria-current={v === current ? "page" : undefined}
              // On phones only first, current and last show, so the row fits 375px.
              className={`${step} type-catalogue !text-[14px] ${
                v === current ? "bg-ink text-bone" : "text-ink/70 hover:text-ink hover:bg-ink/[0.06]"
              } ${v === current || v === 1 || v === total ? "" : "!hidden sm:!inline-flex"}`}
            >
              {v}
            </button>
          ),
        )}
        <button
          type="button"
          onClick={() => onChange(current + 1)}
          disabled={current >= total}
          aria-label="Next page"
          className={`${step} bg-ink text-bone hover:bg-graphite`}
        >
          <ArrowRight size={15} />
        </button>
      </div>
    </nav>
  );
}
