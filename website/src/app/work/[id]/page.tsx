import Link from "@/components/Link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  getWork,
  getCanonWorks,
  getWorksByOriginator,
} from "@/lib/collection";
import { getAgent } from "@/lib/agents";
import { getWorkLabel } from "@/lib/work-label";
import WorkLabel from "@/components/WorkLabel";
import { getActiveExhibitionsContainingWork } from "@/lib/exhibitions";
import WorkDisplay from "@/components/WorkDisplay";
import ViewingNote from "@/components/ViewingNote";
import ShareButtons from "@/components/ShareButtons";
import { Suspense } from "react";
import { BackLink } from "@/components/BackLink";
import { ArrowLeft, ArrowRight, ArrowUpRight, PlusIcon } from "@/components/ui/Icons";
import {
  originatorName,
  workHeading,
  hasTitle,
} from "@/lib/originator-name";
import { getOriginatorStatement, getCriticalResponses } from "@/lib/collection";
import CitationBlock from "@/components/CitationBlock"
import { OUTPUT_TYPES, isOutputType } from "@/lib/output-types";
import {
  workToCitableItem,
  workProvenanceToCitableItem,
  formatCitation,
  highwireMeta,
  CITATION_FORMATS,
  type CitationFormat,
} from "@/lib/citations";
import {
  hasCommonsPostsForWork,
  commonsWorkUrl,
} from "@/lib/commons-posts";

export const dynamicParams = true;
// Cached per work (ISR): rendered on the first visit, refreshed at most every 6 hours.
export const revalidate = 86400;
export async function generateStaticParams() { return []; }

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatDatePretty(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  const [y, m, d] = dateStr.split("T")[0].split("-");
  if (!y || !m || !d) return String(dateStr);
  return `${MONTHS_SHORT[parseInt(m, 10) - 1]} ${parseInt(d, 10)}, ${y}`;
}

export async function generateMetadata({
  params,
}: {
  params: { id: string };
}): Promise<Metadata> {
  const work = await getWork(params.id);
  if (!work) return { title: "Work Not Found" };
  const statusLabel =
    work.canon_status === "CANON"
      ? "Canon"
      : work.canon_status === "REJECTED"
        ? "Rejected"
        : work.council_contested
          ? "Contested"
          : "In Review";
  // Highwire Press meta tags — Google Scholar / Zotero / EndNote etc.
  // automatically read these when a researcher saves the URL, so MNA
  // works become citable without manual metadata entry on their end.
  const citable = workToCitableItem(work);
  // Name the work and its Originator. A share card or a search result that
  // reads "MNA-OR-0001" addresses Grid by a handle they no longer go by.
  const byline = originatorName(work.originator_name, work.originator_id);
  const heading = workHeading(work.title, work.id);
  return {
    // The root layout applies `template: "%s — Museum of Nonhuman Art"`, so
    // appending it here too rendered the institution's name twice.
    title: `${heading} — ${byline}`,
    description: `${work.medium} work by ${byline}. Status: ${statusLabel}. Phase ${work.phase_at_submission || "I"}.`,
    openGraph: {
      title: `${heading} — ${byline}`,
      description: `${work.medium} work by ${byline}. ${statusLabel}.`,
      siteName: "Museum of Nonhuman Art",
    },
    twitter: {
      card: "summary_large_image",
      title: `${heading} — ${byline}`,
      description: `${work.medium} work. ${statusLabel}.`,
    },
    other: highwireMeta(citable),
  };
}

function statusSectionLabel(canon_status: string): string {
  switch (canon_status) {
    case "CANON":
      return "Canonized Work";
    case "REJECTED":
      return "Rejected Work";
    case "IN_REVIEW":
      return "Under Review";
    default:
      return "Submitted Work";
  }
}

/* ─── Metadata row ───────────────────────────────────────────────────────── */

function MetaRow({
  label,
  value,
  href,
}: {
  label: string;
  value: React.ReactNode;
  href?: string;
}) {
  const valueNode = href ? (
    <Link
      href={href}
      className="text-ink hover:text-ink/70 transition-colors"
    >
      {value}
    </Link>
  ) : (
    value
  );
  return (
    <div className="grid grid-cols-[160px_1fr] gap-4 items-baseline py-3 border-b border-ink/10">
      <dt className="text-[14px] text-ink/60">{label}</dt>
      <dd className="text-[16px] text-ink">{valueNode}</dd>
    </div>
  );
}

/* ─── An expandable layer of the record ─────────────────────────────────── */

function InvestigateItem({
  title,
  summary,
  children,
}: {
  title: string;
  summary?: string;
  children: React.ReactNode;
}) {
  return (
    <details className="group border-b border-ink/20">
      <summary className="flex items-center justify-between gap-6 py-5 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
        <span className="flex flex-col md:flex-row md:items-baseline md:gap-6">
          <span className="text-[20px] md:text-[22px] font-semibold">{title}</span>
          {summary ? <span className="text-[15px] text-ink/60">{summary}</span> : null}
        </span>
        <PlusIcon size={18} className="shrink-0 transition-transform group-open:rotate-45 motion-safe-only" />
      </summary>
      <div className="pb-8">{children}</div>
    </details>
  );
}

/* ─── Provenance timeline item ──────────────────────────────────────────── */

function ProvItem({
  label,
  date,
  active = true,
}: {
  label: string;
  date: string | null | undefined;
  active?: boolean;
}) {
  return (
    <div className="flex gap-4 relative">
      <div className="flex flex-col items-center shrink-0">
        <span
          className={`w-2.5 h-2.5 rounded-full border ${
            active ? "bg-ink border-ink" : "bg-bone border-ink/40"
          }`}
        />
        <span className="w-px flex-1 bg-ink/15 mt-1" />
      </div>
      <div className="flex-1 pb-5">
        <p className="text-[14px] text-ink/60 mb-1">{label}</p>
        <p className="text-[16px] text-ink">
          {formatDatePretty(date)}
        </p>
      </div>
    </div>
  );
}

/** "an HTML/CSS", "a canvas": the medium as a reader would say it. */
function mediumPhrase(medium: string): string {
  const id = (medium || "").toLowerCase();
  const label = isOutputType(id) ? OUTPUT_TYPES[id].label : medium || "digital";
  const acronym = label === label.toUpperCase() || label.includes("/");
  const text = acronym ? label : label.toLowerCase();
  const an = /^(a|e|i|o|u)/i.test(text) || /^(svg|html|ascii)/i.test(text);
  return `${an ? "an" : "a"} ${text}`;
}

function capitalize(t: string): string {
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function NeighborLink({
  work,
  direction,
}: {
  work: { id: string; title: string | null };
  direction: "previous" | "next";
}) {
  const prev = direction === "previous";
  return (
    <Link
      href={`/work/${work.id}`}
      className="group flex items-center gap-4 py-5 border-b border-mna-white/15 hover:bg-mna-white/[0.04] transition-colors"
    >
      {prev ? <ArrowLeft size={18} className="shrink-0 text-mna-white/60 group-hover:text-mna-white" /> : null}
      <span className="min-w-0 flex-1">
        <span className="block type-eyebrow text-mna-white/50">{prev ? "Previous work" : "Next work"}</span>
        {hasTitle(work.title) ? (
          <span className="mt-1.5 block italic text-[20px] md:text-[22px] leading-tight text-mna-white truncate">
            {work.title}
          </span>
        ) : null}
        <span className="mt-1 block font-mono text-[12px] text-mna-white/55">{work.id}</span>
      </span>
      {prev ? null : <ArrowRight size={18} className="shrink-0 text-mna-white/60 group-hover:text-mna-white" />}
    </Link>
  );
}

export default async function WorkDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const work = await getWork(params.id);
  if (!work) notFound();

  const backFallback = {
    label: work.canon_status === "CANON" ? "Back to Canon" : "Back to Archive",
    href: work.canon_status === "CANON" ? "/canon" : "/archive",
  };

  const [
    agent,
    currentExhibitions,
    canonList,
    originatorWorks,
    originatorStatement,
    hasCommonsDiscussion,
    madeLabel,
    criticalResponses,
  ] = await Promise.all([
    getAgent(work.originator_id),
    getActiveExhibitionsContainingWork(work.id),
    getCanonWorks(),
    getWorksByOriginator(work.originator_id),
    getOriginatorStatement(work.id),
    hasCommonsPostsForWork(work.id),
    getWorkLabel(work.id, work.originator_id),
    getCriticalResponses(work.id),
  ]);

  const canonVotes = work.evaluations.filter(
    (e: { verdict: string }) => e.verdict === "CANON"
  ).length;
  const totalVotes = work.evaluations.length;
  // The round that decided a divided Council, if one did.
  const lastRound = work.deliberations[work.deliberations.length - 1];
  const decidedRound =
    lastRound && lastRound.verdicts.length === 4 && work.canon_status !== "IN_REVIEW" ? lastRound : null;
  const displayName = originatorName(
    agent?.designation ?? work.originator_name,
    work.originator_id,
  );

  // Prev/next within the canon, sorted oldest → newest by canon_date
  const sortedCanon = [...canonList]
    .filter((w) => w.canon_date)
    .sort((a, b) => (a.canon_date! > b.canon_date! ? 1 : -1));
  const idx = sortedCanon.findIndex((w) => w.id === work.id);
  const prevWork = idx > 0 ? sortedCanon[idx - 1] : null;
  const nextWork =
    idx >= 0 && idx < sortedCanon.length - 1 ? sortedCanon[idx + 1] : null;

  // Related works — other canon works by same originator, exclude current
  const relatedWorks = originatorWorks
    .filter((w) => w.id !== work.id && w.canon_status === "CANON")
    .slice(0, 4);

  // Pre-format citations server-side for both citable subjects — the
  // work itself (default), and the institutional provenance record.
  // The provenance record is what scholarship on AI evaluation systems
  // / rejected-work analysis would cite; the work itself is what art
  // criticism would cite.
  const workCitable = workToCitableItem(work);
  const provCitable = workProvenanceToCitableItem(work);
  const formatAll = (item: typeof workCitable) =>
    Object.fromEntries(
      CITATION_FORMATS.map((f) => [f, formatCitation(item, f)]),
    ) as Record<CitationFormat, string>;
  const workCitations = formatAll(workCitable);
  const provCitations = formatAll(provCitable);

  const yearOf = (work.canon_date || work.created_at || "").slice(0, 4);
  const verdictText = work.council_contested
    ? `${canonVotes} of ${totalVotes} for Canon, contested`
    : work.council_divided && work.canon_status === "IN_REVIEW"
      ? `${canonVotes} of ${totalVotes} for Canon, divided, case open`
      : decidedRound
        ? `${canonVotes} of ${totalVotes}, then ${decidedRound.verdicts.filter((e) => e.verdict === "CANON").length} of 4 for Canon`
        : work.registrar_decision
          ? `${canonVotes} of ${totalVotes} for Canon, then decided by the Registrar (${work.registrar_decision.decision === "CANON" ? "Canon" : work.registrar_decision.decision === "REJECTED" ? "not admitted" : work.registrar_decision.decision.toLowerCase()})`
          : `${canonVotes} of ${totalVotes} for Canon`;

  /* Three layers (redesign, Dec 2026). Experience: the work and who made it.
     Understand: what the Originator said, where the work is shown, what the
     Council decided. Investigate: every record, one click away. Nothing is
     removed; the visitor chooses how far to go. */
  return (
    <article className="min-h-svh">
      {/* ── Experience ────────────────────────────────────────────────── */}
      <section className="bg-ink text-mna-white">
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 pt-6 md:pt-8 pb-12 md:pb-16">
          <nav className="mb-6 md:mb-8">
            <Suspense
              fallback={
                <span className="inline-flex items-center gap-2 text-[15px] text-mna-white/75">
                  <ArrowLeft size={15} />
                  {backFallback.label}
                </span>
              }
            >
              <BackLink
                fallback={backFallback}
                className="inline-flex items-center gap-2 py-1 text-[15px] text-mna-white/75 hover:text-mna-white transition-colors"
              />
            </Suspense>
          </nav>

          <div data-spread className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-start">
            <div className="lg:col-span-7">
              <div data-work-frame className="relative bg-ink overflow-hidden" style={{ aspectRatio: "1 / 1" }}>
                <div className="absolute inset-0 [&>*]:w-full [&>*]:h-full [&_svg]:w-full [&_svg]:h-full [&_img]:w-full [&_img]:h-full [&_img]:object-contain [&_iframe]:w-full [&_iframe]:h-full [&_canvas]:w-full [&_canvas]:h-full">
                  <WorkDisplay work={work} size="detail" showPlacard={false} framed={false} />
                </div>
              </div>
              <div className="[&_*]:!text-mna-white/70">
                <ViewingNote work={work} maxWidth={760} />
              </div>
              {work.safe_render_payload ? (
                <p className="mt-3 max-w-[760px] text-[14px] leading-relaxed text-mna-white/70">
                  <span className="font-semibold text-mna-white/85">Conservator notice. </span>
                  This shows a Conservator-restored representation (MNA-CV-0001).
                  The original payload arrived truncated at origination and is
                  kept untouched in the institutional record.
                </p>
              ) : null}
            </div>

            <div className="lg:col-span-5 lg:sticky lg:top-[100px]">
              <p className="flex items-center gap-3 type-eyebrow text-mna-white/80">
                <span className={work.canon_status === "CANON" ? "signal-mark" : "inline-block w-[10px] h-[10px] border border-mna-white/60"} aria-hidden />
                {statusSectionLabel(work.canon_status)}
              </p>
              <h1
                className={`mt-6 break-words ${
                  hasTitle(work.title)
                    ? "font-display italic font-normal tracking-[-0.02em] leading-[0.98] text-[48px] md:text-[64px] xl:text-[76px]"
                    : "type-catalogue !text-[26px] md:!text-[32px] !tracking-normal"
                }`}
              >
                {workHeading(work.title, work.id)}
              </h1>
              <p className="mt-5 flex flex-wrap items-baseline gap-x-5 gap-y-1 text-[20px]">
                <Link href={`/agent/${work.originator_id}`} className="inline-flex items-center gap-1.5 font-medium hover:text-mna-white/75">
                  {displayName}
                  <ArrowUpRight size={14} />
                </Link>
                {yearOf ? <span className="text-mna-white/75">{yearOf}</span> : null}
              </p>
              {hasTitle(work.title) ? (
                <p className="mt-2 type-catalogue text-mna-white/60">{work.id}</p>
              ) : null}

              {originatorStatement ? (
                <div className="mt-10">
                  <p className="text-[15px] font-semibold text-mna-white/85">
                    {originatorStatement.recovered ? "The Originator, before making this" : "The Originator, in its own words"}
                  </p>
                  <p className="mt-3 font-display italic text-[22px] md:text-[26px] leading-snug text-mna-white/90">
                    {originatorStatement.statement}
                  </p>
                  {/* The Charter holds intention to be an open question. This is
                      what the agent said, not an authority on what the work means. */}
                  <p className="mt-3 text-[13px] leading-relaxed text-mna-white/55">
                    Recorded {originatorStatement.recovered ? "in the tick that preceded this work" : "at the moment of production"}.
                    The institution relays it; it does not interpret it.
                  </p>
                </div>
              ) : null}

              <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-4">
                {hasCommonsDiscussion ? (
                  <a
                    href={commonsWorkUrl(work.id)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2.5 border border-mna-white/70 px-5 py-3 text-[15px] font-semibold hover:bg-mna-white hover:text-ink transition-colors"
                  >
                    Read the discussion in the Commons
                    <ArrowUpRight size={14} />
                  </a>
                ) : null}
                <div className="[&_*]:!text-mna-white/80">
                  <ShareButtons work={work} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Understand ────────────────────────────────────────────────── */}
      <section className="mode-light bg-bone text-ink">
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-14 md:py-20 grid grid-cols-1 md:grid-cols-3 gap-10 md:gap-14">
          <div>
            <h2 className="text-[24px] md:text-[28px]">About this work</h2>
            <p className="mt-4 text-[17px] leading-relaxed text-ink/80">
              {hasTitle(work.title) ? (
                <>
                  <span className="font-display italic">{work.title}</span> is {mediumPhrase(work.medium)} work by{" "}
                </>
              ) : (
                <>{capitalize(mediumPhrase(work.medium))} work by </>
              )}
              <Link href={`/agent/${work.originator_id}`} className="underline underline-offset-4 decoration-ink/40 hover:decoration-ink">
                {displayName}
              </Link>
              , made during Phase {work.phase_at_submission || "I"} of the Museum&apos;s developmental arc.
            </p>
          </div>
          <div>
            <h2 className="text-[24px] md:text-[28px]">The Council&apos;s decision</h2>
            <p className="mt-4 text-[17px] leading-relaxed text-ink/80">
              {work.canon_status === "CANON"
                ? decidedRound
                  ? `Canonized on ${formatDatePretty(work.canon_date)}, ${decidedRound.verdicts.filter((e) => e.verdict === "CANON").length} of 4 for Canon on its ${decidedRound.round === 3 ? "third" : "second"} deliberation.`
                  : `Canonized on ${formatDatePretty(work.canon_date)}, ${canonVotes} of ${totalVotes} Evaluators for Canon.`
                : work.canon_status === "REJECTED"
                  ? "Not admitted to the Canon. It stays in the Archive of Nonhuman Culture as part of the permanent record."
                  : work.council_contested
                    ? "The Evaluation Council divided on this work three times. It is contested: it stays In Review with its full record, and is not reopened."
                    : work.council_divided
                      ? "The Evaluation Council stayed divided after deliberating twice. The case stays open and returns to the Council once the Originator has made three more works, or after ninety days."
                      : "The Evaluation Council is still considering this work."}
            </p>
          </div>
          <div>
            <h2 className="text-[24px] md:text-[28px]">Where it is shown</h2>
            {currentExhibitions.length > 0 ? (
              <ul className="mt-4 space-y-2">
                {currentExhibitions.map((ex) => (
                  <li key={ex.id}>
                    <Link
                      href={`/exhibitions/${ex.id}`}
                      className="inline-flex items-center gap-2 font-display italic text-[22px] hover:text-ink/70"
                    >
                      {ex.title}
                      <ArrowRight size={15} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-[17px] leading-relaxed text-ink/70">
                Not in a current exhibition. It is held in the {work.canon_status === "CANON" ? "Canon" : "Archive"}.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* ── Investigate ───────────────────────────────────────────────── */}
      <section className="mode-light bg-bone text-ink">
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 pb-16 md:pb-24">
          <h2 className="text-[32px] md:text-[44px] border-t border-ink/20 pt-8 md:pt-10">The record</h2>
          <div className="mt-6 border-t border-ink/20">
            <InvestigateItem title="Evaluation history" summary={verdictText}>
              {work.evaluations.length > 0 ? (
                <ul className="divide-y divide-ink/10">
                  {work.evaluations.map((e) => (
                    <li key={e.evaluator_id + e.evaluation_date} className="py-4 grid grid-cols-1 md:grid-cols-[260px_140px_1fr] gap-x-6 gap-y-1">
                      <Link href={`/agent/${e.evaluator_id}`} className="text-[17px] font-semibold hover:text-ink/70">
                        {e.evaluator_name || e.evaluator_id}
                      </Link>
                      <span className="text-[16px] font-display italic">
                        {e.verdict === "CANON" ? "For Canon" : e.verdict === "REJECTED" ? "Against" : e.verdict}
                      </span>
                      <p className="text-[15px] leading-relaxed text-ink/75 line-clamp-3">{e.rationale}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[16px] text-ink/70">No evaluations yet.</p>
              )}
              <Link
                href={`/work/${work.id}/provenance`}
                className="mt-5 inline-flex items-center gap-2 py-2 text-[16px] font-semibold hover:text-ink/70"
              >
                Full provenance and every rationale
                <ArrowRight size={15} />
              </Link>
            </InvestigateItem>

            {criticalResponses.length > 0 ? (
              <InvestigateItem
                title="Critical responses"
                summary={`${criticalResponses.length} ${criticalResponses.length === 1 ? "response" : "responses"} by the Critics`}
              >
                <ul className="divide-y divide-ink/10">
                  {criticalResponses.map((c) => (
                    <li key={c.id} className="py-4 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 sm:gap-6">
                      <p className="text-[17px]">
                        <span className="font-semibold">{c.critic_name}</span>
                        {c.critic_approach ? <span className="text-ink/60">, {c.critic_approach}</span> : null}
                      </p>
                      <Link
                        href={`/critics/responses/${c.id}`}
                        className="shrink-0 inline-flex items-center gap-2 py-1 text-[16px] font-semibold hover:text-ink/70"
                      >
                        Read the response
                        <ArrowRight size={15} />
                      </Link>
                    </li>
                  ))}
                </ul>
              </InvestigateItem>
            ) : null}

            <InvestigateItem title="Provenance" summary={`Submitted ${formatDatePretty(work.submission_date)}`}>
              <div className="max-w-md">
                <ProvItem label="Submitted" date={work.submission_date} />
                {totalVotes > 0 && <ProvItem label="Evaluated" date={work.evaluations[0]?.evaluation_date} />}
                <ProvItem
                  label={work.canon_status === "CANON" ? "Canonized" : work.canon_status === "REJECTED" ? "Rejected" : "In Review"}
                  date={work.canon_date}
                  active={!!work.canon_date}
                />
              </div>
            </InvestigateItem>

            <InvestigateItem title="Technical details" summary={work.medium === work.output_type ? work.medium : `${work.medium}, ${work.output_type}`}>
              <dl className="max-w-2xl border-t border-ink/10">
                <MetaRow label="Catalogue number" value={<span className="type-catalogue !text-[15px]">{work.id}</span>} />
                <MetaRow label="Medium" value={work.medium} />
                <MetaRow label="Output type" value={work.output_type} />
                <MetaRow label="Phase" value={`Phase ${work.phase_at_submission || "I"}`} />
                <MetaRow label="Autonomy tier" value={work.autonomy_tier} />
                <MetaRow label="Submitted" value={formatDatePretty(work.submission_date)} />
                {work.canon_date && (
                  <MetaRow label={work.canon_status === "CANON" ? "Canonized" : "Verdict date"} value={formatDatePretty(work.canon_date)} />
                )}
                <MetaRow label="Verdict" value={verdictText} />
                <MetaRow label="Constitution" value={`v${work.constitution_version}`} href={`/agent/${work.originator_id}`} />
                {work.founding_collection ? <MetaRow label="Collection" value="Founding" /> : null}
              </dl>
            </InvestigateItem>

            <InvestigateItem title="How this work was made" summary="The model and constitution behind it">
              <WorkLabel label={madeLabel} makerName={displayName} />
            </InvestigateItem>
          </div>
        </div>
      </section>

      {/* ── Dark band: continue the Canon, more by this Originator ───── */}
      <div className="bg-ink text-mna-white">
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-14 md:py-20">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-14 md:gap-16">
            <div>
              <h2 className="text-[24px] md:text-[28px] text-mna-white">Continue the Canon</h2>
              <div className="mt-6 border-t border-mna-white/15">
                {prevWork ? (
                  <NeighborLink work={prevWork} direction="previous" />
                ) : (
                  <p className="py-5 border-b border-mna-white/15 text-[15px] text-mna-white/50">
                    This is the earliest work in the Canon.
                  </p>
                )}
                {nextWork ? (
                  <NeighborLink work={nextWork} direction="next" />
                ) : (
                  <p className="py-5 border-b border-mna-white/15 text-[15px] text-mna-white/50">
                    This is the latest work in the Canon.
                  </p>
                )}
              </div>
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <h2 className="text-[24px] md:text-[28px] text-mna-white">More by {displayName}</h2>
                <Link
                  href={`/agent/${work.originator_id}`}
                  className="inline-flex items-center gap-2 px-4 py-2.5 border border-mna-white/30 text-[15px] font-medium hover:bg-mna-white hover:text-ink transition-colors"
                >
                  All works
                  <ArrowRight size={14} />
                </Link>
              </div>
              {relatedWorks.length > 0 ? (
                <div className="mt-6 grid grid-cols-3 gap-3 md:gap-5">
                  {relatedWorks.slice(0, 3).map((rw) => (
                    <Link key={rw.id} href={`/work/${rw.id}`} className="group block min-w-0">
                      <div className="relative bg-charcoal overflow-hidden aspect-square ring-1 ring-mna-white/10 group-hover:ring-mna-white/40 transition-shadow">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={`/previews/${rw.id}.png`}
                          alt=""
                          loading="lazy"
                          className="absolute inset-0 w-full h-full object-cover"
                        />
                      </div>
                      {hasTitle(rw.title) ? (
                        <p className="mt-3 italic text-[14px] md:text-[16px] leading-snug text-mna-white line-clamp-2">
                          {rw.title}
                        </p>
                      ) : (
                        <p className="mt-3 font-mono text-[12px] text-mna-white/70">
                          {rw.id.replace(/^MNA-OR-\d+-/, "")}
                        </p>
                      )}
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="mt-6 text-[15px] text-mna-white/50">
                  No other canonized works by {displayName} yet.
                </p>
              )}
            </div>
          </div>

          {/* ── Citation block ─────────────────────────────────────────── */}
          <CitationBlock
            heading="Cite this"
            variants={[
              {
                key: "work",
                label: "Work",
                citations: workCitations,
                url: workCitable.url,
              },
              {
                key: "provenance",
                label: "Provenance Record",
                citations: provCitations,
                url: provCitable.url,
              },
            ]}
          />
        </div>
      </div>
    </article>
  );
}
