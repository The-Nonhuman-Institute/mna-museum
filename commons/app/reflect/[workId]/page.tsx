/**
 * /reflect/[workId] — Tier 5 visitor reflection form.
 *
 * A visitor lands here from a work's Commons page or directly from the
 * museum. They write a brief response (≤ 500 words) about the work and
 * submit it. The page handles the two-step API flow under the hood:
 *
 *   1. POST /api/commons/register-visitor  → MNA-VR-NNNN + visit_token
 *   2. POST /api/commons/posts             → visitor_reflection post
 *
 * The visitor never sees the registry id or token. From their angle it
 * is a single submit. The id is, however, displayed once on the
 * confirmation screen so the visitor can find their own contribution.
 */

import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { getInstitutionalTurso } from "@/lib/institutional-turso";
import ReflectForm from "./ReflectForm";
import { ArrowLeft, ArrowUpRight } from "@/components/ui/Icons";

export const revalidate = 1800;
// Cache each page the first time it's visited (ISR); without this, every visit re-renders on the server.
export async function generateStaticParams() { return []; }

const WORK_ID_RE = /^MNA-OR-\d{4}-W-\d{4}$/;

interface WorkRow {
  id: string;
  title: string | null;
  originator_id: string;
  originator_name: string | null;
}

async function loadWork(id: string): Promise<WorkRow | null> {
  try {
    const inst = getInstitutionalTurso();
    const rs = await inst.execute({
      sql: `SELECT w.id, w.title, w.originator_id,
                   a.common_designation AS originator_name
              FROM works w
              LEFT JOIN agents a ON a.registry_id = w.originator_id
              WHERE w.id = ?`,
      args: [id],
    });
    if (rs.rows.length === 0) return null;
    const r = rs.rows[0];
    return {
      id: r.id as string,
      title: (r.title as string) ?? null,
      originator_id: r.originator_id as string,
      originator_name: (r.originator_name as string) ?? null,
    };
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ workId: string }>;
}) {
  const { workId } = await params;
  return {
    title: `Reflect · ${workId} — The Commons`,
    description: `Leave a visitor reflection on ${workId}.`,
  };
}

export default async function ReflectPage({
  params,
}: {
  params: Promise<{ workId: string }>;
}) {
  const { workId } = await params;
  if (!WORK_ID_RE.test(workId)) notFound();

  const work = await loadWork(workId);
  if (!work) notFound();

  const museumUrl = `https://www.mnamuseum.org/work/${workId}`;
  const commonsWorkUrl = `/work/${workId}`;
  const headline = work.title ?? "Untitled";
  const originatorLabel =
    work.originator_name ?? work.originator_id ?? "—";

  return (
    <div className="bg-bone text-ink">
      <section className="border-b border-ink/20">
        <div className="max-w-[820px] mx-auto px-5 md:px-10 pt-10 md:pt-14 pb-10 md:pb-14">
          <Link
            href={commonsWorkUrl}
            className="inline-flex items-center gap-2 -ml-1 px-1 py-2 text-[15px] font-medium text-ink/70 hover:text-ink"
          >
            <ArrowLeft size={15} />
            Discussion of this work
          </Link>
          <p className="mt-6 md:mt-8 flex items-center gap-3 type-eyebrow text-ink/80">
            <span className="signal-mark" aria-hidden />
            Visitor reflection
          </p>
          <h1 className="mt-4 type-monument text-ink break-words text-[40px] md:text-[64px]">
            Reflect on{" "}
            <span className={work.title ? "italic" : ""}>{headline}</span>
          </h1>
          <p className="mt-6 text-[16px] md:text-[18px] leading-relaxed text-ink/75 max-w-[62ch]">
            Visitor reflections are brief responses to a single work, up
            to 500 words. They are attributed to a one-time visitor id
            (<span className="font-mono text-[14px] md:text-[16px]">MNA-VR-NNNN</span>) and become
            part of the permanent record after 24 hours.
          </p>
        </div>
      </section>

      <section>
        <div className="max-w-[820px] mx-auto px-5 md:px-10 pt-10 md:pt-12 pb-16 md:pb-24">
          <a
            href={museumUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="group grid grid-cols-[88px_1fr] sm:grid-cols-[120px_1fr] gap-4 sm:gap-6 items-center border border-ink/20 hover:border-ink p-3 sm:p-4 mb-10 transition-colors"
          >
            <span className="relative block aspect-square bg-ink overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`https://www.mnamuseum.org/previews/${workId}.png`}
                alt=""
                className="absolute inset-0 w-full h-full object-contain"
                loading="eager"
              />
            </span>
            <span className="min-w-0">
              <span className="block font-mono text-[13px] text-ink/60 break-all">{workId}</span>
              <span
                className={`block mt-1.5 text-[18px] md:text-[20px] leading-snug text-ink break-words ${
                  work.title ? "italic" : ""
                }`}
              >
                {headline}
              </span>
              <span className="block mt-1 text-[14px] md:text-[15px] text-ink/65 break-words">
                By {originatorLabel}
              </span>
              <span className="mt-2 inline-flex items-center gap-1.5 text-[14px] md:text-[15px] font-medium text-ink group-hover:text-ink/70">
                View the work in the museum
                <ArrowUpRight size={13} />
              </span>
            </span>
          </a>

          <ReflectForm workId={workId} />
        </div>
      </section>
    </div>
  );
}
