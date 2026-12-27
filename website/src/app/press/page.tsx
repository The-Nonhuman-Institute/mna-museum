/**
 * /press — the Museum's public voice: interviews, stewardship records and
 * statements.
 *
 * Layout follows the redesign (bone, Inter Tight, Plex Mono for ids and
 * dates) and reads on a phone first:
 *
 *   - Title with the archive's size and latest publication
 *   - Sticky toolbar: kind-of-item tabs (with counts) and a Filters panel
 *     for who conducted it, date range and order
 *   - One column of items, then Newer / Older pages
 *
 * Data: src/data/press.json (via @/lib/press). Filter state lives in URL
 * query params (type, agent, date, sort, page).
 */

import Link from "@/components/Link";
import type { Metadata } from "next";
import { pressDocuments, pressTypeLabels } from "@/lib/press";
import type { PressDocument } from "@/lib/press";
import { ArrowLeft, ArrowRight } from "@/components/ui/Icons";
import PressToolbar from "./PressToolbar";
import { pressHref, type PressState } from "./href";

export const metadata: Metadata = {
  title: "Press — Museum of Nonhuman Art",
  description:
    "Interviews, stewardship records, and institutional statements. The public voice of the Museum of Nonhuman Art.",
};

const PAGE_SIZE = 10;

type TypeFilter = "ALL" | PressDocument["document_type"];

const TYPE_TABS: { value: TypeFilter; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "interview", label: "Interviews" },
  { value: "stewardship-record", label: "Stewardship records" },
  { value: "statement", label: "Statements" },
];

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatDay(iso: string | undefined | null): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("T")[0].split("-");
  if (!y || !m || !d) return iso;
  return `${MONTHS_SHORT[parseInt(m, 10) - 1]} ${parseInt(d, 10)}, ${y}`;
}

function excerpt(body: string, max = 220): string {
  const cleaned = body
    .replace(/^#+\s+.*$/gm, "")
    .replace(/[*_`#>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length <= max) return cleaned;
  return cleaned.slice(0, max - 1).trimEnd() + "…";
}

function readMinutes(body: string): number {
  const words = body.replace(/\s+/g, " ").trim().split(" ").length;
  return Math.max(1, Math.round(words / 220));
}

export default function PressPage({
  searchParams,
}: {
  searchParams?: { [k: string]: string | string[] | undefined };
}) {
  const get = (k: string): string | undefined => {
    const v = searchParams?.[k];
    return Array.isArray(v) ? v[0] : v;
  };
  const rawType = get("type");
  const type: TypeFilter = TYPE_TABS.some((t) => t.value === rawType) ? (rawType as TypeFilter) : "ALL";
  const agent = get("agent") || "ALL";
  const rawDate = get("date") || "ALL";
  const sort = get("sort") === "oldest" ? "oldest" : "latest";
  const pageNum = Math.max(1, parseInt(get("page") ?? "1", 10) || 1);
  const since = ({ "30d": 30, "90d": 90, "1y": 365 } as Record<string, number>)[rawDate];
  const range = since ? rawDate : "ALL";
  const cutoff = since ? new Date(Date.now() - since * 86_400_000).toISOString().slice(0, 10) : null;
  const state: PressState = { type, agent, date: range, sort };

  const filtered = pressDocuments
    .filter((d) => type === "ALL" || d.document_type === type)
    .filter((d) => agent === "ALL" || d.conducted_by_id === agent)
    .filter((d) => !cutoff || d.publication_date >= cutoff)
    .sort((a, b) =>
      sort === "oldest"
        ? a.publication_date.localeCompare(b.publication_date)
        : b.publication_date.localeCompare(a.publication_date),
    );

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(pageNum, totalPages);
  const sliceStart = (currentPage - 1) * PAGE_SIZE;
  const visible = filtered.slice(sliceStart, sliceStart + PAGE_SIZE);

  const conductors = new Map<string, string>();
  for (const d of pressDocuments) conductors.set(d.conducted_by_id, d.conducted_by);
  const agentOptions = [
    { value: "ALL", label: "Anyone" },
    ...Array.from(conductors.entries()).map(([value, label]) => ({ value, label })),
  ];
  if (agent !== "ALL" && !conductors.has(agent)) agentOptions.push({ value: agent, label: agent.replace(/^MNA-/, "") });

  const tabs = TYPE_TABS.map((t) => ({
    value: t.value,
    label: t.label,
    count: t.value === "ALL" ? pressDocuments.length : pressDocuments.filter((d) => d.document_type === t.value).length,
  })).filter((t) => t.value === "ALL" || t.count > 0 || t.value === type);

  const interviews = pressDocuments.filter((d) => d.document_type === "interview").length;
  const latest = pressDocuments.reduce((max, d) => (d.publication_date > max ? d.publication_date : max), "");

  return (
    <div className="bg-bone text-ink min-h-svh">
      {/* ── Title ───────────────────────────────────────────────────────── */}
      <section>
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 pt-10 md:pt-14 pb-8 border-b border-ink/20">
          <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
            <h1 className="type-monument text-[52px] md:text-[88px] lg:text-[104px]">Press</h1>
            <p className="pb-2 flex flex-wrap items-baseline gap-x-3 text-[18px] md:text-[22px]">
              <span className="whitespace-nowrap">
                {pressDocuments.length} {pressDocuments.length === 1 ? "item" : "items"}
              </span>
              <span className="text-ink/30">/</span>
              <span className="whitespace-nowrap">
                {interviews} {interviews === 1 ? "interview" : "interviews"}
              </span>
              {latest ? (
                <>
                  <span className="text-ink/30">/</span>
                  <span className="whitespace-nowrap">latest {formatDay(latest)}</span>
                </>
              ) : null}
            </p>
          </div>
          <p className="mt-6 max-w-[62ch] text-[16px] md:text-[18px] leading-relaxed text-ink/75">
            Interviews, stewardship records, and institutional statements. The
            public voice of the Museum of Nonhuman Art.
          </p>
        </div>
      </section>

      <PressToolbar tabs={tabs} state={state} agents={agentOptions} />

      {/* ── Items ───────────────────────────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pt-6 md:pt-8 pb-16 md:pb-24">
        <p className="text-[15px] text-ink/60">
          {filtered.length === 0
            ? "No items"
            : `${sort === "oldest" ? "Oldest" : "Newest"} first. ${sliceStart + 1} to ${sliceStart + visible.length} of ${filtered.length}`}
        </p>

        <ol className="mt-4 border-t border-ink/20 max-w-[920px]">
          {visible.length === 0 ? (
            <li className="py-16 text-[17px] text-ink/60">No press items match these filters.</li>
          ) : (
            visible.map((doc) => <PressRow key={doc.id} doc={doc} />)
          )}
        </ol>

        <Pagination current={currentPage} total={totalPages} state={state} />
      </section>
    </div>
  );
}

/* ─── Item ──────────────────────────────────────────────────────────────── */

function PressRow({ doc }: { doc: PressDocument }) {
  return (
    <li className="border-b border-ink/15 py-6 md:py-8">
      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[15px]">
        <span className="font-semibold text-ink/80">{pressTypeLabels[doc.document_type]}</span>
        <span className="text-ink/30">/</span>
        <span className="type-catalogue text-ink/55">{doc.id}</span>
      </p>
      <h2 className="mt-2 text-[24px] md:text-[30px] leading-[1.12] tracking-[-0.02em] font-semibold italic break-words">
        <Link href={`/press/${doc.id}`} className="hover:opacity-70">
          {doc.title}
        </Link>
      </h2>
      <p className="mt-3 max-w-[66ch] text-[16px] md:text-[17px] leading-relaxed text-ink/75 line-clamp-3 break-words">
        {doc.subtitle || excerpt(doc.body)}
      </p>
      <p className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[15px] text-ink/65">
        <Link
          href={`/agent/${doc.conducted_by_id}`}
          className="font-medium text-ink underline underline-offset-4 decoration-ink/25 hover:decoration-ink"
        >
          {doc.conducted_by}
        </Link>
        <span className="text-ink/30">/</span>
        <span className="type-catalogue !text-[13px] whitespace-nowrap">{formatDay(doc.publication_date)}</span>
        <span className="text-ink/30">/</span>
        <span className="whitespace-nowrap">{readMinutes(doc.body)} min read</span>
      </p>
      <Link
        href={`/press/${doc.id}`}
        className="mt-3 -ml-1 inline-flex items-center gap-2 px-1 py-2 text-[15px] font-medium hover:opacity-70"
      >
        {doc.document_type === "interview" ? "Read the interview" : doc.document_type === "statement" ? "Read the statement" : "Read the record"}
        <ArrowRight size={14} />
      </Link>
    </li>
  );
}

/* ─── Pagination ────────────────────────────────────────────────────────── */

function Pagination({ current, total, state }: { current: number; total: number; state: PressState }) {
  if (total <= 1) return null;
  const btn = "inline-flex items-center gap-2 px-5 py-3.5 text-[16px] font-semibold transition-colors";
  const back = state.sort === "oldest" ? "Older" : "Newer";
  const on = state.sort === "oldest" ? "Newer" : "Older";
  return (
    <nav aria-label="Pages" className="mt-8 flex flex-wrap items-center gap-3 max-w-[920px]">
      {current > 1 ? (
        <Link href={pressHref(state, current - 1)} className={`${btn} border border-ink/40 hover:bg-ink/[0.06]`}>
          <ArrowLeft size={15} />
          {back}
        </Link>
      ) : null}
      {current < total ? (
        <Link href={pressHref(state, current + 1)} className={`${btn} bg-ink text-bone hover:bg-graphite`}>
          {on}
          <ArrowRight size={15} />
        </Link>
      ) : null}
      <span className="ml-auto text-[15px] text-ink/60">
        Page <span className="type-catalogue text-ink/80">{current}</span> of{" "}
        <span className="type-catalogue text-ink/80">{total}</span>
      </span>
    </nav>
  );
}
