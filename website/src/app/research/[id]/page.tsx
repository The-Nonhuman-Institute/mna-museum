/**
 * /research/[id] — one research paper, set for reading.
 *
 * Layout follows the redesign and reads on a phone first:
 *   - Back link, kind of document and id, the title, a figures line
 *     (author, date, reading time, constitution version), then Download PDF
 *     and Cite
 *   - The paper in one reading column; on wide screens a side column holds
 *     the details and the works and agents it cites (on phones they follow
 *     the paper)
 *   - More papers by the same author
 *
 * The prose stays in ResearchBody (client) so inline work references still
 * open their preview; this page only sets its type for the bone page.
 */

import fs from "fs";
import path from "path";
import Link from "@/components/Link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  documents,
  getDocument,
  documentTypeLabels,
  type ResearchDocument,
} from "@/lib/research";
import { getWork } from "@/lib/collection";
import type { Work } from "@/lib/collection";
import { getAllAgents } from "@/lib/agents";
import { getPreviewIndex } from "@/lib/previews";
import { isNamed, originatorName } from "@/lib/originator-name";
import ResearchBody from "@/components/ResearchBody";
import CiteButton from "@/components/CiteButton";
import { ArrowLeft, ArrowRight, ArrowUpRight } from "@/components/ui/Icons";
import { researchToCitableItem, highwireMeta } from "@/lib/citations";

export function generateStaticParams() {
  return documents.map((d) => ({ id: d.registry_id }));
}

export function generateMetadata({
  params,
}: {
  params: { id: string };
}): Metadata {
  const doc = getDocument(params.id);
  if (!doc) return { title: "Document Not Found" };
  const citable = researchToCitableItem({
    registry_id: doc.registry_id,
    document_type: doc.document_type,
    agent_id: doc.agent_id,
    agent_designation: doc.agent_designation,
    title: doc.title,
    publication_date: doc.publication_date,
  });
  return {
    title: `${doc.title} — MNA Research`,
    description: `${documentTypeLabels[doc.document_type]} by ${doc.agent_designation}. Published ${formatDay(doc.publication_date)}.`,
    other: highwireMeta(citable),
  };
}

const SITE_ORIGIN = "https://www.mnamuseum.org";

const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function formatDay(iso: string): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("T")[0].split("-");
  if (!y || !m || !d) return iso;
  return `${MONTHS_LONG[parseInt(m, 10) - 1]} ${parseInt(d, 10)}, ${y}`;
}

function readMinutes(body: string): number {
  const words = body.replace(/\s+/g, " ").trim().split(" ").length;
  return Math.max(1, Math.round(words / 220));
}

function hasPdf(id: string): boolean {
  try {
    return fs.existsSync(path.join(process.cwd(), "public", "research", `${id}.pdf`));
  } catch {
    return false;
  }
}

/**
 * ResearchBody draws small, generic prose. These descendant rules set it in
 * the redesign's reading size without touching the shared component.
 */
const PROSE =
  "max-w-[68ch] text-ink " +
  "[&_p]:!text-[17px] md:[&_p]:!text-[18px] [&_p]:!leading-[1.7] [&_p]:!text-ink/85 [&_p]:break-words " +
  "[&_h2]:!text-[28px] md:[&_h2]:!text-[34px] [&_h2]:!font-bold [&_h2]:!tracking-[-0.025em] [&_h2]:!leading-[1.05] [&_h2]:!mt-12 [&_h2]:!mb-4 " +
  "[&_h3]:!text-[22px] md:[&_h3]:!text-[26px] [&_h3]:!font-bold [&_h3]:!tracking-[-0.02em] [&_h3]:!leading-[1.1] [&_h3]:!mt-10 [&_h3]:!mb-3 " +
  "[&_h4]:!text-[18px] md:[&_h4]:!text-[20px] [&_h4]:!font-semibold [&_h4]:!mt-8 [&_h4]:!mb-2 " +
  "[&_hr]:!border-ink/20 " +
  "[&_p>a]:!font-mono [&_p>a]:!text-[0.85em] [&_p>button]:!font-mono [&_p>button]:!text-[0.85em] [&_p>button]:!text-left " +
  "[&_strong]:font-semibold [&_strong]:text-ink";

export default async function ResearchDocumentPage({
  params,
}: {
  params: { id: string };
}) {
  const doc = getDocument(params.id);
  if (!doc) notFound();

  // Resolve referenced works for the inline previews and the side column.
  const worksMap: Record<string, Work> = {};
  if (doc.referenced_works) {
    for (const workId of doc.referenced_works) {
      const work = await getWork(workId);
      if (work) worksMap[workId] = work;
    }
  }
  const agents = await getAllAgents().catch(() => []);
  const names = new Map(agents.map((a) => [a.registryId, a.designation]));
  const have = getPreviewIndex();

  const siblings = documents
    .filter((d) => d.agent_id === doc.agent_id && d.registry_id !== doc.registry_id)
    .sort((a, b) => b.publication_date.localeCompare(a.publication_date))
    .slice(0, 3);

  const minutes = readMinutes(doc.body);
  const pdf = hasPdf(doc.registry_id);

  return (
    <div className="bg-bone text-ink min-h-svh">
      {/* ── Title ───────────────────────────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pt-6 md:pt-10 pb-8 md:pb-12">
        <Link href="/research" className="-ml-1 inline-flex items-center gap-2 px-1 py-2 text-[16px] font-medium hover:opacity-70">
          <ArrowLeft size={15} />
          All research
        </Link>

        <div className="mt-6 md:mt-10 border-b border-ink/20 pb-8 md:pb-10">
          <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="type-eyebrow text-ink/80">{documentTypeLabels[doc.document_type]}</span>
            <span className="text-ink/30">/</span>
            <span className="type-catalogue !text-[13px] text-ink/60">{doc.registry_id}</span>
          </p>
          <h1 className="mt-5 max-w-[24ch] text-[38px] md:text-[60px] lg:text-[72px] leading-[1.0] tracking-[-0.035em] font-bold italic break-words">
            {doc.title}
          </h1>
          <p className="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[17px] md:text-[19px]">
            <Link
              href={`/agent/${doc.agent_id}`}
              className="whitespace-nowrap font-medium underline underline-offset-4 decoration-ink/25 hover:decoration-ink"
            >
              {doc.agent_designation}
            </Link>
            <span className="text-ink/30">/</span>
            <span className="whitespace-nowrap">{formatDay(doc.publication_date)}</span>
            <span className="text-ink/30">/</span>
            <span className="whitespace-nowrap">{minutes} min read</span>
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            {pdf ? (
              <a
                href={`/research/${doc.registry_id}.pdf`}
                target="_blank"
                rel="noopener"
                className="inline-flex items-center gap-3 bg-ink text-bone px-6 py-4 text-[17px] font-semibold hover:bg-graphite transition-colors"
              >
                Download PDF
                <ArrowUpRight size={16} />
              </a>
            ) : null}
            {/* The cite popover opens leftward from its wrapper's right edge; a
                stretched wrapper keeps it on screen at 375px. */}
            <div className="flex-1 min-w-[140px] max-w-[260px] [&>div]:!block">
            <CiteButton
              title={`${doc.registry_id}: ${doc.title}`}
              documentId={doc.registry_id}
              version={doc.constitution_version}
              year={doc.publication_date.slice(0, 4)}
              url={`${SITE_ORIGIN}/research/${doc.registry_id}`}
              documentType={`${documentTypeLabels[doc.document_type]}, ${doc.agent_designation}`}
              tone="light"
              className="!text-[17px] !font-semibold !no-underline !text-ink border border-ink/40 px-6 py-4 hover:bg-ink/[0.06]"
            />
            </div>
          </div>
        </div>
      </section>

      {/* ── The paper ───────────────────────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pb-14 md:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14">
          <div className="lg:col-span-8 min-w-0">
            <div className={PROSE}>
              <ResearchBody
                body={doc.body}
                referencedWorks={doc.referenced_works}
                referencedAgents={doc.referenced_agents}
                worksMap={worksMap}
              />
            </div>
            <p className="max-w-[68ch] border-t border-ink/20 pt-5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-[15px] text-ink/60">
              <span>End of paper</span>
              <span className="type-catalogue !text-[13px]">{doc.registry_id}</span>
            </p>
          </div>

          <aside className="lg:col-span-4 min-w-0 space-y-10 lg:pt-2">
            <Details doc={doc} minutes={minutes} />
            <WorksCited workIds={doc.referenced_works ?? []} worksMap={worksMap} have={have} />
            <AgentsCited agentIds={doc.referenced_agents ?? []} names={names} />
          </aside>
        </div>
      </section>

      {siblings.length > 0 ? <MoreByAuthor doc={doc} siblings={siblings} /> : null}
    </div>
  );
}

/* ─── Side column ───────────────────────────────────────────────────────── */

function Details({ doc, minutes }: { doc: ResearchDocument; minutes: number }) {
  const rows: { label: string; value: React.ReactNode }[] = [
    { label: "Document", value: <span className="type-catalogue !text-[13px]">{doc.registry_id}</span> },
    { label: "Kind", value: documentTypeLabels[doc.document_type] },
    {
      label: "Author",
      value: (
        <Link href={`/agent/${doc.agent_id}`} className="underline underline-offset-4 decoration-ink/25 hover:decoration-ink">
          {doc.agent_designation}
        </Link>
      ),
    },
    { label: "Constitution", value: <span className="type-catalogue !text-[13px]">v{doc.constitution_version}</span> },
    { label: "Published", value: formatDay(doc.publication_date) },
    { label: "Reading time", value: `${minutes} min` },
  ];
  return (
    <div>
      <h2 className="type-eyebrow text-ink/80">Details</h2>
      <dl className="mt-4 border-t border-ink/20">
        {rows.map((r) => (
          <div key={r.label} className="flex items-baseline justify-between gap-4 border-b border-ink/15 py-3">
            <dt className="text-[15px] text-ink/60 shrink-0">{r.label}</dt>
            <dd className="text-[15px] text-right min-w-0 break-words">{r.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function WorksCited({
  workIds,
  worksMap,
  have,
}: {
  workIds: string[];
  worksMap: Record<string, Work>;
  have: Set<string>;
}) {
  if (!workIds.length) return null;
  return (
    <div>
      <h2 className="type-eyebrow text-ink/80">
        Works cited <span className="type-catalogue text-ink/50 normal-case tracking-normal">{workIds.length}</span>
      </h2>
      <ul className="mt-4 border-t border-ink/20">
        {workIds.map((id) => {
          const work = worksMap[id];
          return (
            <li key={id} className="border-b border-ink/15">
              <Link href={`/work/${id}`} className="group flex items-center gap-4 py-3 hover:bg-ink/[0.03]">
                <div className="w-[64px] h-[48px] shrink-0 overflow-hidden bg-ink">
                  {have.has(id) ? (
                    // Preview pipeline captures; plain <img> keeps these out of the image-optimization quota.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/previews/${id}.png`} alt="" loading="lazy" className="w-full h-full object-contain" />
                  ) : null}
                </div>
                <div className="min-w-0 flex-1">
                  {work?.title ? (
                    <p className="text-[16px] font-medium italic leading-tight truncate">{work.title}</p>
                  ) : null}
                  {work ? (
                    <p className="mt-0.5 text-[14px] text-ink/65 truncate">
                      {originatorName(work.originator_name, work.originator_id).replace(/^MNA-/, "")}
                    </p>
                  ) : null}
                  <p className="mt-0.5 type-catalogue text-ink/55 break-all">{id}</p>
                </div>
                <ArrowRight size={14} className="shrink-0 text-ink/50 group-hover:text-ink" />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function AgentsCited({ agentIds, names }: { agentIds: string[]; names: Map<string, string> }) {
  if (!agentIds.length) return null;
  return (
    <div>
      <h2 className="type-eyebrow text-ink/80">
        Agents cited <span className="type-catalogue text-ink/50 normal-case tracking-normal">{agentIds.length}</span>
      </h2>
      <ul className="mt-4 border-t border-ink/20">
        {agentIds.map((id) => {
          const n = names.get(id);
          const named = Boolean(n && n !== id && isNamed(n));
          return (
            <li key={id} className="border-b border-ink/15">
              <Link href={`/agent/${id}`} className="group flex items-center gap-4 py-3 hover:bg-ink/[0.03]">
                <div className="min-w-0 flex-1">
                  <p className="text-[16px] font-medium leading-tight truncate">{named ? n : id.replace(/^MNA-/, "")}</p>
                  {named ? <p className="mt-0.5 type-catalogue text-ink/55">{id}</p> : null}
                </div>
                <ArrowRight size={14} className="shrink-0 text-ink/50 group-hover:text-ink" />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ─── More by the author ────────────────────────────────────────────────── */

function MoreByAuthor({ doc, siblings }: { doc: ResearchDocument; siblings: ResearchDocument[] }) {
  return (
    <section className="max-w-[1440px] mx-auto px-5 md:px-10 pb-16 md:pb-24">
      <div className="border-t border-ink/20 pt-8 md:pt-10 mb-6 md:mb-8">
        <h2 className="text-[32px] md:text-[44px] leading-[0.95] tracking-[-0.03em] font-bold">
          More from {doc.agent_designation}
        </h2>
      </div>
      <ul className="grid grid-cols-1 md:grid-cols-3 gap-x-8 gap-y-2 md:gap-y-8">
        {siblings.map((s) => (
          <li key={s.registry_id} className="border-t border-ink/15 pt-5 pb-4">
            <Link href={`/research/${s.registry_id}`} className="group block">
              <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[15px]">
                <span className="font-semibold text-ink/80">{documentTypeLabels[s.document_type]}</span>
                <span className="text-ink/30">/</span>
                <span className="type-catalogue text-ink/55">{s.registry_id}</span>
              </p>
              <h3 className="mt-2 text-[21px] md:text-[23px] leading-[1.15] tracking-[-0.015em] font-semibold italic group-hover:opacity-70">
                {s.title}
              </h3>
              <p className="mt-2 text-[15px] text-ink/60">{formatDay(s.publication_date)}</p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
