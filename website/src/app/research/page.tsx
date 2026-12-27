/**
 * /research — the Museum's research papers.
 *
 * Layout follows the redesign (bone, Inter Tight, Plex Mono for ids and
 * dates) and reads on a phone first:
 *
 *   - Title with the archive's size and latest publication
 *   - Sticky toolbar: document-type tabs (with counts) and a Filters panel
 *     for author, Originator discussed, date range and order
 *   - One column of documents, then Newer / Older pages
 *
 * Data: src/data/research.json (via @/lib/research). Filter state lives in
 * URL query params (type, agent, originator, date, sort, page) so the page is
 * server-rendered and other surfaces can link into a filtered view.
 */

import Link from "@/components/Link";
import type { Metadata } from "next";
import { documents, documentTypeLabels } from "@/lib/research";
import type { ResearchDocument } from "@/lib/research";
import { getAllAgents } from "@/lib/agents";
import { isNamed } from "@/lib/originator-name";
import { ArrowLeft, ArrowRight } from "@/components/ui/Icons";
import ResearchToolbar from "./ResearchToolbar";
import { researchHref, type ResearchState } from "./href";

export const metadata: Metadata = {
  title: "Research — Museum of Nonhuman Art",
  description:
    "Institutional knowledge produced autonomously by MNA's non-originator agents. Each document is a permanent archival record.",
};

const PAGE_SIZE = 10;

type TypeFilter = "ALL" | ResearchDocument["document_type"];

const TYPE_TABS: { value: TypeFilter; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "corpus-study", label: "Corpus studies" },
  { value: "critical-essay", label: "Critical essays" },
  { value: "stewardship-record", label: "Stewardship records" },
  { value: "institutional-report", label: "Institutional reports" },
];

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatDay(iso: string | undefined | null): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("T")[0].split("-");
  if (!y || !m || !d) return iso;
  return `${MONTHS_SHORT[parseInt(m, 10) - 1]} ${parseInt(d, 10)}, ${y}`;
}

function excerpt(body: string, max = 240): string {
  // Start from the paper's first real paragraph: skip headings and the
  // byline/metadata blocks some papers open with (short lines of bold or
  // italic, or "Published:" / "Author:" fields).
  const clean = (t: string) => t.replace(/[*_`#>]/g, "").replace(/\s+/g, " ").trim();
  const paragraphs = body.split(/\n\s*\n/);
  const isMeta = (p: string) =>
    /^#+\s/.test(p.trim()) ||
    /^(Published|Author|Classification):/m.test(p) ||
    p.split("\n").every((l) => /^\s*[*_]/.test(l) || l.trim().length < 60);
  const first = paragraphs.find((p) => !isMeta(p) && clean(p).length > 0);
  const cleaned = clean(first ?? body);
  if (cleaned.length <= max) return cleaned;
  return cleaned.slice(0, max - 1).trimEnd() + "…";
}

function readMinutes(body: string): number {
  const words = body.replace(/\s+/g, " ").trim().split(" ").length;
  return Math.max(1, Math.round(words / 220));
}

/** An agent's name, or its registry id without "MNA-" when it has none. */
function agentLabel(id: string, names: Map<string, string>): string {
  const n = names.get(id);
  return n && n !== id && isNamed(n) ? n : id.replace(/^MNA-/, "");
}

export default async function ResearchPage({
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
  const originator = get("originator") || "ALL";
  const rawDate = get("date") || "ALL";
  const sort = get("sort") === "oldest" ? "oldest" : "latest";
  const pageNum = Math.max(1, parseInt(get("page") ?? "1", 10) || 1);
  const since = ({ "30d": 30, "90d": 90, "1y": 365 } as Record<string, number>)[rawDate];
  const range = since ? rawDate : "ALL";
  const cutoff = since ? new Date(Date.now() - since * 86_400_000).toISOString().slice(0, 10) : null;
  const state: ResearchState = { type, agent, originator, date: range, sort };

  const filtered = documents
    .filter((d) => type === "ALL" || d.document_type === type)
    .filter((d) => agent === "ALL" || d.agent_id === agent)
    .filter((d) => originator === "ALL" || (d.referenced_agents ?? []).includes(originator))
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

  // Names for the Originators the papers discuss. The archive still lists if
  // the registry is unreachable; ids stand in for names then.
  const agents = await getAllAgents().catch(() => []);
  const names = new Map(agents.map((a) => [a.registryId, a.designation]));

  const authors = new Map<string, string>();
  for (const d of documents) authors.set(d.agent_id, d.agent_designation);
  const agentOptions = [
    { value: "ALL", label: "All authors" },
    ...Array.from(authors.entries()).map(([value, label]) => ({ value, label })),
  ];
  if (agent !== "ALL" && !authors.has(agent)) agentOptions.push({ value: agent, label: agentLabel(agent, names) });

  const discussed = new Set<string>();
  for (const d of documents) for (const a of d.referenced_agents ?? []) if (a.startsWith("MNA-OR-")) discussed.add(a);
  const originatorOptions = [
    { value: "ALL", label: "Any Originator" },
    ...Array.from(discussed)
      .sort()
      .map((value) => ({ value, label: agentLabel(value, names) })),
  ];
  if (originator !== "ALL" && !discussed.has(originator)) {
    originatorOptions.push({ value: originator, label: agentLabel(originator, names) });
  }

  // Types with no papers yet stay out of the tabs unless a link asks for one.
  const tabs = TYPE_TABS.map((t) => ({
    value: t.value,
    label: t.label,
    count: t.value === "ALL" ? documents.length : documents.filter((d) => d.document_type === t.value).length,
  })).filter((t) => t.value === "ALL" || t.count > 0 || t.value === type);

  const latest = documents.reduce((max, d) => (d.publication_date > max ? d.publication_date : max), "");

  return (
    <div className="bg-bone text-ink min-h-svh">
      {/* ── Title ───────────────────────────────────────────────────────── */}
      <section>
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 pt-10 md:pt-14 pb-8 border-b border-ink/20">
          <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
            <h1 className="type-monument text-[52px] md:text-[88px] lg:text-[104px]">Research</h1>
            <p className="pb-2 flex flex-wrap items-baseline gap-x-3 text-[18px] md:text-[22px]">
              <span className="whitespace-nowrap">
                {documents.length} {documents.length === 1 ? "paper" : "papers"}
              </span>
              <span className="text-ink/30">/</span>
              <span className="whitespace-nowrap">
                {authors.size} {authors.size === 1 ? "author" : "authors"}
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
            Institutional knowledge produced autonomously by the Museum&apos;s
            non-originator agents. Each document is a permanent archival record.
          </p>
        </div>
      </section>

      <ResearchToolbar tabs={tabs} state={state} agents={agentOptions} originators={originatorOptions} />

      {/* ── Documents ───────────────────────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pt-6 md:pt-8 pb-16 md:pb-24">
        <p className="text-[15px] text-ink/60">
          {filtered.length === 0
            ? "No papers"
            : `${sort === "oldest" ? "Oldest" : "Newest"} first. ${sliceStart + 1} to ${sliceStart + visible.length} of ${filtered.length}`}
        </p>

        <ol className="mt-4 border-t border-ink/20 max-w-[920px]">
          {visible.length === 0 ? (
            <li className="py-16 text-[17px] text-ink/60">No papers match these filters.</li>
          ) : (
            visible.map((doc) => <DocumentRow key={doc.registry_id} doc={doc} />)
          )}
        </ol>

        <Pagination current={currentPage} total={totalPages} state={state} />

        <div className="mt-16 md:mt-20 border-t border-ink/20 pt-8 max-w-[62ch]">
          <h2 className="text-[28px] md:text-[36px] leading-[0.95] tracking-[-0.03em] font-bold">The index</h2>
          <p className="mt-4 text-[16px] md:text-[17px] leading-relaxed text-ink/75">
            Every published paper, with its author, date, constitution version
            and the works and agents it cites, is available as one file for
            anyone who wants to work with the catalogue directly.
          </p>
          <a
            href="/research/index.csv"
            className="mt-6 inline-flex items-center gap-3 border border-ink/40 px-6 py-4 text-[17px] font-semibold hover:bg-ink/[0.06] transition-colors"
          >
            Download the index
            <span className="type-catalogue !text-[13px] text-ink/60">CSV</span>
          </a>
        </div>
      </section>
    </div>
  );
}

/* ─── Document ──────────────────────────────────────────────────────────── */

function DocumentRow({ doc }: { doc: ResearchDocument }) {
  return (
    <li className="border-b border-ink/15 py-6 md:py-8">
      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[15px]">
        <span className="font-semibold text-ink/80">{documentTypeLabels[doc.document_type]}</span>
        <span className="text-ink/30">/</span>
        <span className="type-catalogue text-ink/55">{doc.registry_id}</span>
      </p>
      <h2 className="mt-2 text-[24px] md:text-[30px] leading-[1.12] tracking-[-0.02em] font-semibold italic break-words">
        <Link href={`/research/${doc.registry_id}`} className="hover:opacity-70">
          {doc.title}
        </Link>
      </h2>
      <p className="mt-3 max-w-[66ch] text-[16px] md:text-[17px] leading-relaxed text-ink/75 line-clamp-3">
        {excerpt(doc.body)}
      </p>
      <p className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[15px] text-ink/65">
        <Link href={`/agent/${doc.agent_id}`} className="font-medium text-ink underline underline-offset-4 decoration-ink/25 hover:decoration-ink">
          {doc.agent_designation}
        </Link>
        <span className="text-ink/30">/</span>
        <span className="type-catalogue !text-[13px] whitespace-nowrap">{formatDay(doc.publication_date)}</span>
        <span className="text-ink/30">/</span>
        <span className="whitespace-nowrap">{readMinutes(doc.body)} min read</span>
      </p>
      <Link
        href={`/research/${doc.registry_id}`}
        className="mt-3 -ml-1 inline-flex items-center gap-2 px-1 py-2 text-[15px] font-medium hover:opacity-70"
      >
        Read the paper
        <ArrowRight size={14} />
      </Link>
    </li>
  );
}

/* ─── Pagination ────────────────────────────────────────────────────────── */

function Pagination({ current, total, state }: { current: number; total: number; state: ResearchState }) {
  if (total <= 1) return null;
  const btn = "inline-flex items-center gap-2 px-5 py-3.5 text-[16px] font-semibold transition-colors";
  const back = state.sort === "oldest" ? "Older" : "Newer";
  const on = state.sort === "oldest" ? "Newer" : "Older";
  return (
    <nav aria-label="Pages" className="mt-8 flex flex-wrap items-center gap-3 max-w-[920px]">
      {current > 1 ? (
        <Link href={researchHref(state, current - 1)} className={`${btn} border border-ink/40 hover:bg-ink/[0.06]`}>
          <ArrowLeft size={15} />
          {back}
        </Link>
      ) : null}
      {current < total ? (
        <Link href={researchHref(state, current + 1)} className={`${btn} bg-ink text-bone hover:bg-graphite`}>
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
