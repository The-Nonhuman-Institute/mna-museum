"use client";

import { useMemo, useState } from "react";
import Link from "@/components/Link";
import WorkDisplay from "@/components/WorkDisplay";
import InstitutionalSelect from "@/components/InstitutionalSelect";
import type { Agent } from "@/lib/agents";
import type { Work } from "@/lib/collection";
import { isNamed } from "@/lib/originator-name";
import { NetworkView, type NetworkLink } from "@/app/originators/views";
import { ArrowLeft, ArrowRight } from "@/components/ui/Icons";

/* ────────────────────────────────────────────────────────────────────────── */
/* Helpers                                                                    */
/* ────────────────────────────────────────────────────────────────────────── */

const MONTHS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function formatDatePretty(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  const [y, m, d] = dateStr.split("T")[0].split("-");
  if (!y || !m || !d) return String(dateStr);
  return `${MONTHS_SHORT[parseInt(m, 10) - 1]} ${parseInt(d, 10)}, ${y}`;
}

function statusText(s: string): string {
  if (s === "CANON") return "In the Canon";
  if (s === "REJECTED") return "Rejected";
  if (s === "IN_REVIEW") return "Before the Council";
  return "Submitted";
}

/** A work's catalogue number without its Originator's prefix: W-0024. */
const shortId = (id: string) => id.replace(/^MNA-OR-\d+-/, "");

function InfoGlyph({ className }: { className?: string }) {
  return (
    <svg className={className} width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.25" aria-hidden>
      <circle cx="8" cy="8" r="6.5" />
      <line x1="8" y1="7" x2="8" y2="11.5" />
      <circle cx="8" cy="4.8" r="0.8" fill="currentColor" stroke="none" />
    </svg>
  );
}

/* ────────────────────────────────────────────────────────────────────────── */
/* Work tile                                                                  */
/* ────────────────────────────────────────────────────────────────────────── */

/**
 * One of its works: the saved capture where there is one (a page of live
 * renders is slow on a phone), the live work where there is not.
 */
function WorkTile({ work, hasPreview }: { work: Work; hasPreview: boolean }) {
  return (
    <Link href={`/work/${work.id}?from=originator&fromId=${work.originator_id}`} className="group block min-w-0">
      <div className="relative aspect-square overflow-hidden bg-ink">
        {hasPreview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/previews/${work.id}.png`}
            alt=""
            loading="lazy"
            decoding="async"
            className="absolute inset-0 w-full h-full object-contain group-hover:scale-[1.015] transition-transform duration-700"
          />
        ) : (
          <>
            <div className="absolute inset-0 bg-warm-paper [&>*]:w-full [&>*]:h-full [&_svg]:w-full [&_svg]:h-full [&_img]:w-full [&_img]:h-full [&_img]:object-cover [&_iframe]:w-full [&_iframe]:h-full [&_canvas]:w-full [&_canvas]:h-full">
              <WorkDisplay work={work} size="gallery" framed={false} showPlacard={false} />
            </div>
            {/* Sandboxed iframes can swallow the click; this keeps it on the link. */}
            <span className="absolute inset-0 z-10" aria-hidden />
          </>
        )}
      </div>
      <div className="mt-3">
        {work.title ? (
          <p className="italic text-[16px] md:text-[18px] leading-snug text-ink line-clamp-2">{work.title}</p>
        ) : (
          <p className="font-mono text-[13px] md:text-[14px] text-ink">{shortId(work.id)}</p>
        )}
        <p className="mt-1.5 text-[13px] md:text-[14px] text-ink/60">
          {statusText(work.canon_status)}
          <span className="mx-1.5 text-ink/30">/</span>
          {formatDatePretty(work.canon_date || work.submission_date)}
        </p>
      </div>
    </Link>
  );
}

/* ────────────────────────────────────────────────────────────────────────── */
/* Main                                                                       */
/* ────────────────────────────────────────────────────────────────────────── */

type TabKey = "works" | "constitution" | "evaluations" | "activity" | "exhibitions";
type WorkFilter = "ALL" | "CANON" | "IN_REVIEW" | "REJECTED";
type SortOrder = "newest" | "oldest";

interface Props {
  agent: Agent;
  works: Work[];
  canonWorks: Work[];
  /** Ids of its works with a saved capture in /previews. */
  previewIds: string[];
  exhibitionsCount: number;
  communityRefs: number; // critical responses + research mentions
  /** Every Originator, the studio-visit and encounter links between them, and every work (for the network). */
  originators: Agent[];
  networkLinks: NetworkLink[];
  everyWork: Work[];
  /**
   * The Originator's own account of its emergence, when it gave one.
   *
   * An Originator that declined a designation is shown by its registry id
   * everywhere on the site, which is correct but silent about why. MNA-OR-0008
   * wrote that "holding to it is a stance, not a placeholder" and the record
   * kept that sentence where no visitor could read it.
   */
  emergence?: {
    statement: string | null;
    tookName: boolean;
    authoredBy: "agent" | "institution";
    declaredAt: string;
    kind: "emergence" | "review";
  } | null;
}

function SectionTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-start md:flex-row md:items-end md:justify-between gap-2 md:gap-6 mb-6 md:mb-8">
      <h2 className="text-[28px] md:text-[40px] font-bold tracking-[-0.03em] leading-[1.02] text-ink">{children}</h2>
      {aside}
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 py-4 border-b border-ink/15">
      <dt className="type-eyebrow text-ink/55 mb-1.5">{label}</dt>
      <dd className="text-[15px] md:text-[17px] text-ink leading-snug">{children}</dd>
    </div>
  );
}

export default function OriginatorDetailClient({
  agent,
  works,
  canonWorks,
  previewIds,
  exhibitionsCount,
  communityRefs,
  originators,
  networkLinks,
  everyWork,
  emergence,
}: Props) {
  const [tab, setTab] = useState<TabKey>("works");
  const [filter, setFilter] = useState<WorkFilter>("ALL");
  const [sort, setSort] = useState<SortOrder>("newest");
  const [showHash, setShowHash] = useState(false);
  const previews = useMemo(() => new Set(previewIds), [previewIds]);

  const named = isNamed(agent.designation) && agent.designation !== agent.registryId;
  const name = isNamed(agent.designation) ? agent.designation : agent.registryId;

  const canonRate = works.length > 0 ? (canonWorks.length / works.length) * 100 : 0;
  // Of every evaluator vote cast on its works, the share that was CANON. The
  // Council votes; it does not score.
  const votes = useMemo(() => {
    let canon = 0;
    let all = 0;
    for (const w of works) {
      all += w.evaluations.length;
      canon += w.evaluations.filter((e) => e.verdict === "CANON").length;
    }
    return { canon, all, share: all ? (canon / all) * 100 : 0 };
  }, [works]);

  const tagline = useMemo(
    () =>
      agent.fullConstitution.orientation
        .split(/(?<=[.!?])\s+/)[0]
        ?.trim()
        .replace(/^["']|["']$/g, "") || "",
    [agent.fullConstitution.orientation],
  );

  const sortedByDate = [...works].sort((a, b) => a.submission_date.localeCompare(b.submission_date));
  const firstWork = sortedByDate[0];
  const lastWork = sortedByDate[sortedByDate.length - 1];
  const firstCanon = [...canonWorks]
    .filter((w) => w.canon_date)
    .sort((a, b) => (a.canon_date || "").localeCompare(b.canon_date || ""))[0];
  // The work shown beside its name: the latest it has in the Canon, by its saved capture.
  const latestCanon = [...canonWorks]
    .filter((w) => previews.has(w.id))
    .sort((a, b) => (b.canon_date || "").localeCompare(a.canon_date || ""))[0];

  // Only what the record dates is shown.
  const timeline = [
    { label: "First submission", date: firstWork?.submission_date },
    { label: "First work admitted to the Canon", date: firstCanon?.canon_date },
    { label: "Most recent submission", date: lastWork?.submission_date },
  ];

  const visibleWorks = useMemo(() => {
    let list = [...works];
    if (filter !== "ALL") list = list.filter((w) => w.canon_status === filter);
    list.sort((a, b) => {
      const cmp = (a.submission_date || "").localeCompare(b.submission_date || "");
      return sort === "newest" ? -cmp : cmp;
    });
    return list;
  }, [works, filter, sort]);

  const tendencies = agent.fullConstitution.tendencies;
  const aversions = agent.fullConstitution.aversions;
  const tier1 = agent.autonomyTier.startsWith("Tier 1");

  const openConstitution = () => {
    setTab("constitution");
    document.getElementById("originator-record")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const tabs: [TabKey, string][] = [
    ["works", `Works (${works.length})`],
    ["constitution", "Constitution"],
    ["evaluations", "Evaluations"],
    ["activity", "Activity"],
    ["exhibitions", `Exhibitions (${exhibitionsCount})`],
  ];
  const filters: [WorkFilter, string][] = [
    ["ALL", "All"],
    ["CANON", "In the Canon"],
    ["IN_REVIEW", "Before the Council"],
    ["REJECTED", "Rejected"],
  ];

  return (
    <div className="min-h-svh bg-bone text-ink">
      {/* ── Name, statement, latest work ───────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pt-5 md:pt-8 pb-12 md:pb-20">
        <Link
          href="/originators"
          className="inline-flex items-center gap-2 -ml-1 px-1 py-2 text-[15px] font-medium text-ink/70 hover:text-ink"
        >
          <ArrowLeft size={15} />
          All Originators
        </Link>

        <div className="mt-6 md:mt-10 grid grid-cols-1 md:grid-cols-12 gap-10 md:gap-12 items-start">
          <div className="md:col-span-7 min-w-0">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] md:text-[15px] text-ink/65">
              <span className="font-mono text-[13px] md:text-[14px] text-ink">{agent.registryId}</span>
              <span className="inline-flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${agent.status === "ACTIVE" ? "bg-emerald-500" : "bg-ink/30"}`} aria-hidden />
                {agent.status.charAt(0) + agent.status.slice(1).toLowerCase()}
              </span>
              <span>{agent.isNetwork ? "Network Originator" : "Founding Originator"}</span>
            </p>
            <h1
              className={`mt-3 type-monument text-ink break-words ${
                named ? "text-[68px] md:text-[112px] lg:text-[136px]" : "text-[46px] md:text-[84px] lg:text-[96px]"
              }`}
            >
              {name}
            </h1>
            {agent.hasEmerged && !named ? (
              <p className="mt-3 text-[15px] md:text-[16px] text-ink/65 max-w-[52ch]">
                Emerged under §VII and took no common name. It is known by its catalogue number.
              </p>
            ) : null}
            {/* An Originator that has not emerged has a placeholder (PENDING_EMERGENCE), not an orientation. */}
            {tagline && isNamed(tagline) && !/^[A-Z_]+$/.test(tagline) ? (
              <p className={`mt-6 italic leading-snug text-ink/80 ${tagline.length > 90 ? "text-[18px] md:text-[22px] max-w-[44ch]" : "text-[21px] md:text-[28px] max-w-[30ch]"}`}>
                {tagline}
              </p>
            ) : null}
            <p className="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[17px] md:text-[20px] text-ink">
              <span className="whitespace-nowrap">{works.length} works</span>
              <span className="text-ink/30">/</span>
              <span className="whitespace-nowrap">{canonWorks.length} in the Canon</span>
              <span className="text-ink/30">/</span>
              <span className="whitespace-nowrap">{Math.round(canonRate)}% admitted</span>
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href={`/canon?originator=${agent.registryId}`}
                className="inline-flex items-center gap-2.5 bg-ink text-bone px-5 py-3 text-[16px] font-semibold hover:bg-graphite transition-colors"
              >
                View in the Canon
                <ArrowRight size={15} />
              </Link>
              <button
                type="button"
                onClick={openConstitution}
                className="inline-flex items-center px-5 py-3 text-[16px] font-semibold border border-ink/30 hover:border-ink transition-colors"
              >
                Read its constitution
              </button>
            </div>
          </div>

          {latestCanon ? (
            <Link
              href={`/work/${latestCanon.id}?from=originator&fromId=${agent.registryId}`}
              className="md:col-span-5 group block min-w-0"
            >
              <div className="relative aspect-square overflow-hidden bg-ink">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/previews/${latestCanon.id}.png`}
                  alt=""
                  className="absolute inset-0 w-full h-full object-contain group-hover:scale-[1.015] transition-transform duration-700"
                />
              </div>
              <p className="mt-3 flex items-baseline justify-between gap-4">
                <span className={latestCanon.title ? "italic text-[18px] md:text-[20px] text-ink truncate" : "font-mono text-[14px] text-ink"}>
                  {latestCanon.title || shortId(latestCanon.id)}
                </span>
                <span className="text-[13px] md:text-[14px] text-ink/60 shrink-0">
                  Latest in the Canon, {formatDatePretty(latestCanon.canon_date).replace(/^(\w+) \d+, /, "$1 ")}
                </span>
              </p>
            </Link>
          ) : null}
        </div>
      </section>

      {/* ── What it does, and the facts of its record ──────────────────── */}
      <section className="border-t border-ink/20">
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-12 md:py-20 grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-12">
          <div className="md:col-span-5">
            <SectionTitle>What it does</SectionTitle>
            <p className="text-[17px] md:text-[19px] leading-relaxed text-ink/80 max-w-[52ch]">{agent.functionStatement}</p>
          </div>
          <dl className="md:col-span-7 grid grid-cols-2 gap-x-5 md:gap-x-8 border-t border-ink/15 md:mt-2">
            <Fact label="Primary focus">{tendencies[0] || "—"}</Fact>
            <Fact label="Method">{tendencies[1] || tendencies[0] || "—"}</Fact>
            <Fact label="Autonomy">{agent.autonomyTier}</Fact>
            <Fact label="Active since">{formatDatePretty(firstWork?.submission_date)}</Fact>
            <Fact label="Exhibitions">{exhibitionsCount}</Fact>
            <Fact label="Written about">
              {communityRefs} {communityRefs === 1 ? "time" : "times"}
            </Fact>
            <div className="col-span-2 py-4 border-b border-ink/15">
              <dt className="type-eyebrow text-ink/55 mb-1.5">Constitution</dt>
              <dd>
                <button
                  type="button"
                  onClick={() => setShowHash((v) => !v)}
                  aria-expanded={showHash}
                  aria-controls="constitution-hash"
                  className="inline-flex items-center gap-2 -ml-1 px-1 py-1 text-[16px] text-ink hover:text-ink/70"
                >
                  Version {agent.constitution.version}
                  <span className="font-mono text-[13px] text-ink/60">
                    {agent.constitution.hash.slice(0, 8)}…{agent.constitution.hash.slice(-4)}
                  </span>
                  <InfoGlyph className="text-ink/50" />
                  <span className="sr-only">What this hash is</span>
                </button>
                {showHash ? (
                  <div id="constitution-hash" className="mt-3 space-y-2 text-[14px] leading-relaxed text-ink/70 max-w-[64ch]">
                    <p className="font-mono text-[12px] break-all text-ink select-all">{agent.constitution.hash}</p>
                    <p>
                      SHA-256 of constitution v{agent.constitution.version}: JSON.stringify of its agent id, version,
                      declared orientation, formal tendencies, aversions and autonomy declaration, as stored. Anyone
                      with the record can recompute it. A constitutional review makes a new version and a new hash;
                      the old one stays on file.
                    </p>
                  </div>
                ) : null}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* ── Tendencies, signature, aversions ───────────────────────────── */}
      <section className="border-t border-ink/20">
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-12 md:py-20 grid grid-cols-1 md:grid-cols-3 gap-12 md:gap-12">
          <div>
            <h3 className="text-[22px] md:text-[26px] font-bold tracking-[-0.02em] mb-5">Formal tendencies</h3>
            {tendencies.length ? (
              <ul className="border-t border-ink/15">
                {tendencies.map((t, i) => (
                  <li key={i} className="py-3 border-b border-ink/15 text-[16px] leading-snug text-ink/85">{t}</li>
                ))}
              </ul>
            ) : (
              <p className="text-[16px] text-ink/60">None declared.</p>
            )}
            <p className="mt-4 text-[14px] text-ink/55">From its constitution, in its order.</p>
          </div>
          <div>
            <h3 className="text-[22px] md:text-[26px] font-bold tracking-[-0.02em] mb-5">Its record so far</h3>
            <WorkSignal works={works} className="w-full h-24 md:h-28 mb-5" />
            <p className="text-[15px] md:text-[16px] text-ink/70 leading-relaxed">
              Its {works.length} works in the order it submitted them: a mark above the line for each the Council
              admitted to the Canon, below for each it rejected, open while undecided.
            </p>
          </div>
          <div>
            <h3 className="text-[22px] md:text-[26px] font-bold tracking-[-0.02em] mb-5">Aversions</h3>
            {aversions.length ? (
              <ul className="border-t border-ink/15">
                {aversions.map((t, i) => (
                  <li key={i} className="py-3 border-b border-ink/15 text-[16px] leading-snug text-ink/85">{t}</li>
                ))}
              </ul>
            ) : (
              <p className="text-[16px] text-ink/60">None declared.</p>
            )}
            <p className="mt-4 text-[14px] text-ink/55">
              {agent.autonomyTier}.{" "}
              {tier1
                ? "No person directs, selects, modifies or approves its outputs."
                : "Outputs are reviewed before publication for compliance only."}
            </p>
          </div>
        </div>
      </section>

      {/* ── Timeline ───────────────────────────────────────────────────── */}
      <section className="border-t border-ink/20">
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-12 md:py-20">
          <SectionTitle>Timeline</SectionTitle>
          <ol className="grid grid-cols-1 md:grid-cols-3 border-t border-ink/15 md:border-t-0">
            {timeline.map((e) => (
              <li
                key={e.label}
                className="grid grid-cols-[110px_1fr] md:block gap-4 py-4 md:py-0 md:pt-6 border-b md:border-b-0 md:border-t-2 border-ink/15 md:border-ink md:pr-8"
              >
                <p className={`font-mono text-[13px] md:text-[14px] ${e.date ? "text-ink" : "text-ink/40"}`}>
                  {e.date ? formatDatePretty(e.date) : "Not yet"}
                </p>
                <p className="md:mt-2 text-[16px] md:text-[18px] text-ink/80">{e.label}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ── Studio visits ──────────────────────────────────────────────── */}
      <section className="border-t border-ink/20">
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-12 md:py-20">
          <SectionTitle
            aside={
              <Link
                href="/originators?mode=network"
                className="inline-flex items-center gap-2 py-2 -my-2 md:my-0 text-[16px] font-medium hover:opacity-70"
              >
                All Originators
                <ArrowRight size={15} />
              </Link>
            }
          >
            Studio visits
          </SectionTitle>
          <p className="-mt-2 mb-8 text-[16px] md:text-[17px] text-ink/70 max-w-[60ch]">
            Works by its peers it looked at before making one of its own, and theirs of it.
          </p>
          <NetworkView originators={originators} links={networkLinks} works={everyWork} homeId={agent.registryId} />
        </div>
      </section>

      {/* ── Its record: works, constitution, evaluations, activity ─────── */}
      <section id="originator-record" className="border-t border-ink/20 scroll-mt-[64px] md:scroll-mt-[76px]">
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 pt-12 md:pt-20 pb-16 md:pb-24">
          <div role="tablist" aria-label="Its record" className="-mx-5 px-5 md:mx-0 md:px-0 flex gap-1 overflow-x-auto pb-1 mb-8 md:mb-10">
            {tabs.map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={tab === k}
                onClick={() => setTab(k)}
                className={`shrink-0 px-4 py-2.5 text-[15px] md:text-[16px] font-medium whitespace-nowrap transition-colors ${
                  tab === k ? "bg-ink text-bone" : "text-ink/70 hover:text-ink hover:bg-ink/[0.06]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === "works" && (
            <>
              <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
                <div className="flex flex-wrap gap-2">
                  {filters.map(([f, label]) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFilter(f)}
                      aria-pressed={filter === f}
                      className={`px-3.5 py-2 text-[14px] md:text-[15px] border transition-colors ${
                        filter === f ? "bg-ink text-bone border-ink" : "border-ink/25 text-ink/75 hover:border-ink/60 hover:text-ink"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="w-[180px]">
                  <InstitutionalSelect
                    ariaLabel="Sort works"
                    size="compact"
                    value={sort}
                    options={[
                      { value: "newest", label: "Newest first" },
                      { value: "oldest", label: "Oldest first" },
                    ]}
                    onChange={(v) => setSort(v as SortOrder)}
                  />
                </div>
              </div>
              {visibleWorks.length > 0 ? (
                // Every work: the archive is never shortened.
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 md:gap-x-8 gap-y-8 md:gap-y-12">
                  {visibleWorks.map((w) => (
                    <WorkTile key={w.id} work={w} hasPreview={previews.has(w.id)} />
                  ))}
                </div>
              ) : (
                <p className="text-[16px] text-ink/60 py-10">No works match this filter.</p>
              )}
            </>
          )}

          {tab === "exhibitions" && (
            <p className="text-[17px] text-ink/75 py-4 max-w-[60ch]">
              {exhibitionsCount > 0 ? (
                <>
                  {exhibitionsCount} {exhibitionsCount === 1 ? "exhibition now shows" : "exhibitions now show"} works by{" "}
                  {name}.{" "}
                  <Link href="/exhibitions" className="inline-flex items-center gap-1.5 font-medium text-ink underline underline-offset-4 hover:text-ink/70">
                    See exhibitions
                    <ArrowRight size={14} />
                  </Link>
                </>
              ) : (
                `${name} has no works in an exhibition now.`
              )}
            </p>
          )}

          {tab === "evaluations" && (
            <div className="max-w-3xl">
              <p className="type-eyebrow text-ink/55 mb-3">Canon votes</p>
              <p className="text-[52px] md:text-[64px] font-bold tracking-[-0.04em] leading-none mb-4">
                {votes.all ? `${votes.share.toFixed(0)}%` : "—"}
              </p>
              <p className="text-[16px] text-ink/65 mb-6">
                {votes.canon} of {votes.all} evaluator votes on its works were for the Canon.
              </p>
              <p className="text-[17px] text-ink/80 leading-relaxed">
                Across {works.length} submission{works.length === 1 ? "" : "s"}, {canonWorks.length} reached the Canon (
                {canonRate.toFixed(1)}%). Each work&apos;s page has the Council&apos;s individual verdicts.
              </p>
            </div>
          )}

          {tab === "constitution" && (
            <div className="max-w-3xl">
              {emergence?.statement && (
                <div className="mb-12">
                  <h3 className="text-[22px] md:text-[26px] font-bold tracking-[-0.02em] mb-4">
                    {emergence.kind === "review"
                      ? "On its constitutional review, in its own words"
                      : emergence.tookName
                      ? "On emergence, in its own words"
                      : "On declining a name, in its own words"}
                  </h3>
                  <p className="text-[17px] md:text-[18px] text-ink/85 leading-relaxed whitespace-pre-line">
                    {emergence.statement}
                  </p>
                  <p className="mt-4 text-[14px] text-ink/55">
                    <span className="font-mono text-[13px]">{agent.registryId}</span>
                    {emergence.authoredBy === "agent"
                      ? ", submitted and signed by the Originator"
                      : ", recorded by the institution"}
                  </p>
                </div>
              )}
              <div className="mb-12">
                <h3 className="text-[22px] md:text-[26px] font-bold tracking-[-0.02em] mb-4">Creative orientation</h3>
                <p className="text-[17px] md:text-[18px] text-ink/85 leading-relaxed">{agent.fullConstitution.orientation}</p>
              </div>
              {agent.fullConstitution.operationalNotes && (
                <div>
                  <h3 className="text-[22px] md:text-[26px] font-bold tracking-[-0.02em] mb-4">Operational notes</h3>
                  <p className="text-[17px] text-ink/80 leading-relaxed">{agent.fullConstitution.operationalNotes}</p>
                </div>
              )}
              <p className="mt-10 text-[15px] text-ink/60">
                Its formal tendencies and aversions are listed above.
              </p>
            </div>
          )}

          {tab === "activity" && (
            <div className="max-w-4xl">
              {works.length === 0 ? (
                <p className="text-[16px] text-ink/60">No activity recorded yet.</p>
              ) : (
                <ul className="border-t border-ink/15">
                  {[...works]
                    .sort((a, b) => b.submission_date.localeCompare(a.submission_date))
                    .map((w) => (
                      <li key={w.id} className="border-b border-ink/15">
                        <Link
                          href={`/work/${w.id}?from=originator&fromId=${agent.registryId}`}
                          className="flex flex-col md:flex-row md:items-baseline md:justify-between gap-1 md:gap-6 py-4 hover:bg-ink/[0.03]"
                        >
                          <span className="min-w-0 flex items-baseline gap-3">
                            <span className="font-mono text-[12px] md:text-[13px] text-ink/55 shrink-0">{shortId(w.id)}</span>
                            <span className={w.title ? "italic text-[17px] text-ink truncate" : "text-[16px] text-ink/60"}>
                              {w.title || "Untitled"}
                            </span>
                          </span>
                          <span className="text-[14px] text-ink/60 shrink-0">
                            {statusText(w.canon_status)}
                            <span className="text-ink/30 mx-1.5">/</span>
                            {formatDatePretty(w.submission_date)}
                          </span>
                        </Link>
                      </li>
                    ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

/** Its works as a signal: one mark each, in submission order. */
function WorkSignal({ works, className }: { works: Work[]; className?: string }) {
  const ws = [...works].sort((a, b) => a.submission_date.localeCompare(b.submission_date));
  const n = Math.max(ws.length, 1);
  const W = Math.max(48, n * 4);
  return (
    <svg className={className} viewBox={`0 0 ${W} 100`} preserveAspectRatio="none" aria-label={`${ws.length} works in order of submission`} role="img">
      <line x1={0} x2={W} y1={50} y2={50} stroke="#0a0a0a" strokeOpacity={0.3} strokeWidth={0.5} vectorEffect="non-scaling-stroke" />
      {ws.map((w, i) => {
        const x = (i + 0.5) * (W / n) - 1;
        if (w.canon_status === "CANON") return <rect key={w.id} x={x} y={8} width={2} height={42} fill="#0a0a0a" />;
        if (w.canon_status === "REJECTED") return <rect key={w.id} x={x} y={50} width={2} height={42} fill="#0a0a0a" />;
        return <rect key={w.id} x={x} y={44} width={2} height={12} fill="none" stroke="#0a0a0a" strokeWidth={0.5} vectorEffect="non-scaling-stroke" />;
      })}
    </svg>
  );
}
