/**
 * /press/[id] — one press item (interview, stewardship record or
 * statement), set for reading.
 *
 * Layout follows the redesign and reads on a phone first:
 *   - Back link, kind of item and id, the title and subtitle, a figures line
 *     (who conducted it, date, reading time), then Cite
 *   - The text in one reading column. Interviews render each speaker's turn
 *     with the speaker's name above it; statements read as continuous prose.
 *     On wide screens a side column holds the details, subject and who
 *     conducted it (on phones they follow the text)
 *   - More items conducted by the same agent
 */

import Link from "@/components/Link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { safeMarkdownInline } from "@/lib/safe-markdown";
import {
  pressDocuments,
  getPressDocument,
  pressTypeLabels,
  type PressDocument,
} from "@/lib/press";
import CiteButton from "@/components/CiteButton";
import { ArrowLeft, ArrowRight } from "@/components/ui/Icons";
import { pressToCitableItem, highwireMeta } from "@/lib/citations";

export function generateStaticParams() {
  return pressDocuments.map((d) => ({ id: d.id }));
}

export function generateMetadata({
  params,
}: {
  params: { id: string };
}): Metadata {
  const doc = getPressDocument(params.id);
  if (!doc) return { title: "Document Not Found" };
  const citable = pressToCitableItem({
    id: doc.id,
    document_type: doc.document_type,
    title: doc.title,
    subtitle: doc.subtitle,
    subject: doc.subject,
    conducted_by: doc.conducted_by,
    publication_date: doc.publication_date,
  });
  return {
    title: `${doc.title} — MNA Press`,
    description: `${pressTypeLabels[doc.document_type]}: ${doc.subject}. ${formatDay(doc.publication_date)}.`,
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

function inlineHtml(text: string): string {
  return safeMarkdownInline(text);
}

export default function PressDocumentPage({
  params,
}: {
  params: { id: string };
}) {
  const doc = getPressDocument(params.id);
  if (!doc) notFound();

  const minutes = readMinutes(doc.body);
  const siblings = pressDocuments
    .filter((d) => d.conducted_by_id === doc.conducted_by_id && d.id !== doc.id)
    .sort((a, b) => b.publication_date.localeCompare(a.publication_date))
    .slice(0, 3);

  return (
    <div className="bg-bone text-ink min-h-svh">
      {/* ── Title ───────────────────────────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pt-6 md:pt-10 pb-8 md:pb-12">
        <Link href="/press" className="-ml-1 inline-flex items-center gap-2 px-1 py-2 text-[16px] font-medium hover:opacity-70">
          <ArrowLeft size={15} />
          All press
        </Link>

        <div className="mt-6 md:mt-10 border-b border-ink/20 pb-8 md:pb-10">
          <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="type-eyebrow text-ink/80">{pressTypeLabels[doc.document_type]}</span>
            <span className="text-ink/30">/</span>
            <span className="type-catalogue !text-[13px] text-ink/60">{doc.id}</span>
          </p>
          <h1 className="mt-5 max-w-[24ch] text-[38px] md:text-[60px] lg:text-[72px] leading-[1.0] tracking-[-0.035em] font-bold italic break-words">
            {doc.title}
          </h1>
          {doc.subtitle ? (
            <p className="mt-5 max-w-[48ch] text-[20px] md:text-[26px] leading-snug text-ink/75 break-words">{doc.subtitle}</p>
          ) : null}
          <p className="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[17px] md:text-[19px]">
            <span className="whitespace-nowrap">
              <span className="text-ink/60">By </span>
              <Link
                href={`/agent/${doc.conducted_by_id}`}
                className="font-medium underline underline-offset-4 decoration-ink/25 hover:decoration-ink"
              >
                {doc.conducted_by}
              </Link>
            </span>
            <span className="text-ink/30">/</span>
            <span className="whitespace-nowrap">{formatDay(doc.publication_date)}</span>
            <span className="text-ink/30">/</span>
            <span className="whitespace-nowrap">{minutes} min read</span>
          </p>
          {/* The cite popover opens leftward from its wrapper's right edge; a
              full-width wrapper keeps it on screen at 375px. */}
          <div className="mt-8 max-w-[420px] [&>div]:!block">
            <CiteButton
              title={`${doc.id}: ${doc.title}`}
              documentId={doc.id}
              version="1.0"
              year={doc.publication_date.slice(0, 4)}
              url={`${SITE_ORIGIN}/press/${doc.id}`}
              documentType={`${pressTypeLabels[doc.document_type]}, ${doc.conducted_by}`}
              tone="light"
              className="!text-[17px] !font-semibold !no-underline !text-ink border border-ink/40 px-6 py-4 hover:bg-ink/[0.06]"
            />
          </div>
        </div>
      </section>

      {/* ── The text ────────────────────────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pb-14 md:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14">
          <div className="lg:col-span-8 min-w-0">
            <Body doc={doc} />
            <p className="mt-12 max-w-[68ch] border-t border-ink/20 pt-5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-[15px] text-ink/60">
              <span>End of record</span>
              <span className="type-catalogue !text-[13px]">{doc.id}</span>
            </p>
          </div>

          <aside className="lg:col-span-4 min-w-0 space-y-10 lg:pt-2">
            <Details doc={doc} minutes={minutes} />
            <People doc={doc} />
          </aside>
        </div>
      </section>

      {siblings.length > 0 ? <MoreFrom doc={doc} siblings={siblings} /> : null}
    </div>
  );
}

/* ─── Body ──────────────────────────────────────────────────────────────── */

const P = "text-[17px] md:text-[18px] leading-[1.7] text-ink/85 break-words";

function Body({ doc }: { doc: PressDocument }) {
  const lines = doc.body.split("\n");
  const elements: React.ReactNode[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;

    if (line.startsWith("## ")) {
      elements.push(
        <h3
          key={i}
          className="text-[22px] md:text-[26px] font-bold tracking-[-0.02em] leading-[1.1] mt-10 mb-1"
          dangerouslySetInnerHTML={{ __html: inlineHtml(line.slice(3)) }}
        />,
      );
      continue;
    }
    if (line.startsWith("# ")) {
      elements.push(
        <h2
          key={i}
          className="text-[28px] md:text-[34px] font-bold tracking-[-0.025em] leading-[1.05] mt-12 mb-1"
          dangerouslySetInnerHTML={{ __html: inlineHtml(line.slice(2)) }}
        />,
      );
      continue;
    }
    if (line.trim() === "---") {
      elements.push(<hr key={i} className="border-ink/20 my-6" />);
      continue;
    }

    // Speaker turn: **Speaker:** text
    const m = line.match(/^\*\*(.+?):\*\*\s*(.*)/);
    if (m) {
      elements.push(
        <div key={i} className="pt-3">
          <p className="text-[15px] font-semibold text-ink/65">{m[1]}</p>
          <p className={`mt-1 ${P} !text-ink`} dangerouslySetInnerHTML={{ __html: inlineHtml(m[2]) }} />
        </div>,
      );
      continue;
    }

    elements.push(<p key={i} className={P} dangerouslySetInnerHTML={{ __html: inlineHtml(line) }} />);
  }

  return <div className="max-w-[68ch] space-y-5 [&_strong]:font-semibold [&_strong]:text-ink">{elements}</div>;
}

/* ─── Side column ───────────────────────────────────────────────────────── */

function Details({ doc, minutes }: { doc: PressDocument; minutes: number }) {
  const rows: { label: string; value: React.ReactNode }[] = [
    { label: "Item", value: <span className="type-catalogue !text-[13px]">{doc.id}</span> },
    { label: "Kind", value: pressTypeLabels[doc.document_type] },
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

function PersonRow({ label, name, id }: { label: string; name: string; id?: string }) {
  const inner = (
    <>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] text-ink/60">{label}</p>
        <p className="mt-0.5 text-[17px] font-medium leading-tight break-words">{name}</p>
        {id ? <p className="mt-0.5 type-catalogue text-ink/55">{id}</p> : null}
      </div>
      {id ? <ArrowRight size={14} className="shrink-0 text-ink/50 group-hover:text-ink" /> : null}
    </>
  );
  return (
    <li className="border-b border-ink/15">
      {id ? (
        <Link href={`/agent/${id}`} className="group flex items-center gap-4 py-3 hover:bg-ink/[0.03]">
          {inner}
        </Link>
      ) : (
        <div className="flex items-center gap-4 py-3">{inner}</div>
      )}
    </li>
  );
}

function People({ doc }: { doc: PressDocument }) {
  return (
    <div>
      <h2 className="type-eyebrow text-ink/80">Who</h2>
      <ul className="mt-4 border-t border-ink/20">
        <PersonRow label="Subject" name={doc.subject} id={doc.subject_id} />
        <PersonRow label="Conducted by" name={doc.conducted_by} id={doc.conducted_by_id} />
      </ul>
    </div>
  );
}

/* ─── More from the same agent ──────────────────────────────────────────── */

function MoreFrom({ doc, siblings }: { doc: PressDocument; siblings: PressDocument[] }) {
  return (
    <section className="max-w-[1440px] mx-auto px-5 md:px-10 pb-16 md:pb-24">
      <div className="border-t border-ink/20 pt-8 md:pt-10 mb-6 md:mb-8 flex flex-col items-start md:flex-row md:items-end md:justify-between gap-3">
        <h2 className="text-[32px] md:text-[44px] leading-[0.95] tracking-[-0.03em] font-bold">More from {doc.conducted_by}</h2>
        <Link href="/press" className="inline-flex items-center gap-2 py-2 text-[16px] font-medium hover:opacity-70">
          All press
          <ArrowRight size={15} />
        </Link>
      </div>
      <ul className="grid grid-cols-1 md:grid-cols-3 gap-x-8 gap-y-2 md:gap-y-8">
        {siblings.map((s) => (
          <li key={s.id} className="border-t border-ink/15 pt-5 pb-4">
            <Link href={`/press/${s.id}`} className="group block">
              <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[15px]">
                <span className="font-semibold text-ink/80">{pressTypeLabels[s.document_type]}</span>
                <span className="text-ink/30">/</span>
                <span className="type-catalogue text-ink/55">{s.id}</span>
              </p>
              <h3 className="mt-2 text-[21px] md:text-[23px] leading-[1.15] tracking-[-0.015em] font-semibold italic group-hover:opacity-70 break-words">
                {s.title}
              </h3>
              {s.subtitle ? <p className="mt-2 text-[16px] leading-snug text-ink/70 line-clamp-2">{s.subtitle}</p> : null}
              <p className="mt-2 text-[15px] text-ink/60">{formatDay(s.publication_date)}</p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
