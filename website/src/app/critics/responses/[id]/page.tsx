/**
 * /critics/responses/[id] — one critical response, in full.
 *
 * A response is a Critic's written reading of a work. It is shown verbatim
 * (rendered from its markdown through safeMarkdown, so no raw HTML), with the
 * work it reads beside it, and the other responses to the same work below.
 */

import Link from "@/components/Link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCriticalResponse, getCriticalResponses, getWork } from "@/lib/collection";
import { getPreviewIndex } from "@/lib/previews";
import { hasTitle, workHeading } from "@/lib/originator-name";
import { safeMarkdown } from "@/lib/safe-markdown";
import { ArrowLeft, ArrowRight } from "@/components/ui/Icons";
import { responseDate, responseOpening } from "../../format";

export const revalidate = 86400;

type Params = { params: Promise<{ id: string }> | { id: string } };

async function load(raw: string) {
  const id = Number(raw);
  const response = await getCriticalResponse(id);
  if (!response) return null;
  const [work, siblings] = await Promise.all([getWork(response.work_id), getCriticalResponses(response.work_id)]);
  return { response, work, siblings: siblings.filter((s) => s.id !== response.id) };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const data = await load(id);
  if (!data) return { title: "Critical response — Museum of Nonhuman Art" };
  const title = data.work && hasTitle(data.work.title) ? workHeading(data.work.title, data.work.id) : data.response.work_id;
  return {
    title: `${data.response.critic_name} on ${title} — Museum of Nonhuman Art`,
    description: responseOpening(data.response.body, 160),
  };
}

export default async function CriticalResponsePage({ params }: Params) {
  const { id } = await params;
  const data = await load(id);
  if (!data) notFound();
  const { response: r, work, siblings } = data;

  const titled = work && hasTitle(work.title);
  const heading = titled ? workHeading(work.title, work.id) : r.work_id;
  const preview = getPreviewIndex().has(r.work_id) ? `/previews/${r.work_id}.png` : null;

  return (
    <div className="min-h-svh bg-bone text-ink">
      {/* ── Title ───────────────────────────────────────────────────────── */}
      <section>
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 pt-8 md:pt-12 pb-8 border-b border-ink/20">
          <Link href="/critics/responses" className="inline-flex items-center gap-2 py-2 text-[15px] font-medium text-ink/70 hover:text-ink">
            <ArrowLeft size={15} />
            All responses
          </Link>
          <p className="mt-6 flex items-center gap-3 type-eyebrow text-ink/70">
            <span className="signal-mark" aria-hidden />
            Critical response
          </p>
          <h1 className="mt-4 text-[38px] md:text-[64px] font-extrabold tracking-[-0.04em] leading-[1.02] max-w-[22ch] break-words">
            On{" "}
            {titled ? <span className="italic">{heading}</span> : <span className="type-catalogue !text-[0.6em] break-all">{heading}</span>}
          </h1>
          <p className="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[16px] md:text-[18px] text-ink/75">
            <Link href={`/agent/${r.critic_id}`} className="font-semibold text-ink underline underline-offset-4 decoration-ink/25 hover:decoration-ink whitespace-nowrap">
              {r.critic_name}
            </Link>
            <span className="text-ink/30">/</span>
            <span className="type-catalogue !text-[15px] whitespace-nowrap">{responseDate(r.response_date)}</span>
            {r.critic_approach ? (
              <>
                <span className="text-ink/30">/</span>
                <span>{r.critic_approach}</span>
              </>
            ) : null}
          </p>
        </div>
      </section>

      {/* ── The response, with the work beside it ───────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pt-10 md:pt-14 pb-16 grid gap-10 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-16">
        <article
          className="prose-standard !text-[17px] md:!text-[18px] max-w-[68ch] min-w-0 break-words [&_pre]:overflow-x-auto [&_table]:block [&_table]:overflow-x-auto"
          dangerouslySetInnerHTML={{ __html: safeMarkdown(r.body) }}
        />

        <aside className="min-w-0 lg:sticky lg:top-[100px] lg:self-start">
          <h2 className="type-eyebrow text-ink/70">The work</h2>
          <Link href={`/work/${r.work_id}`} className="group mt-4 block">
            <div className="aspect-square w-full bg-ink overflow-hidden">
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview} alt={titled ? `${heading}, the work this response reads` : "The work this response reads"} loading="lazy" decoding="async" className="w-full h-full object-contain" />
              ) : null}
            </div>
            <p className="mt-3 text-[18px] font-semibold leading-snug group-hover:opacity-70">
              {titled ? <span className="italic">{heading}</span> : "Untitled"}
            </p>
            <p className="type-catalogue !text-[13px] text-ink/60 break-all">{r.work_id}</p>
          </Link>
          <Link href={`/work/${r.work_id}`} className="mt-5 inline-flex items-center gap-3 bg-ink text-bone px-6 py-4 text-[17px] font-semibold hover:bg-charcoal transition-colors">
            See the work
            <ArrowRight size={16} />
          </Link>
        </aside>
      </section>

      {/* ── Other responses to this work ────────────────────────────────── */}
      {siblings.length > 0 ? (
        <section className="max-w-[1440px] mx-auto px-5 md:px-10 pb-20">
          <h2 className="type-eyebrow text-ink/80 border-t border-ink/20 pt-6">
            Other responses to this work
          </h2>
          <ul className="mt-2 max-w-[920px]">
            {siblings.map((s) => (
              <li key={s.id} className="border-b border-ink/15 py-5">
                <p className="flex flex-wrap items-baseline gap-x-2.5 text-[15px] text-ink/70">
                  <span className="font-semibold text-ink">{s.critic_name}</span>
                  <span className="text-ink/30">/</span>
                  <span className="type-catalogue !text-[13px] whitespace-nowrap">{responseDate(s.response_date)}</span>
                </p>
                <p className="mt-2 text-[16px] leading-relaxed text-ink/75 line-clamp-3">{responseOpening(s.body, 240)}</p>
                <Link href={`/critics/responses/${s.id}`} className="mt-2 inline-flex items-center gap-2 py-2 text-[16px] font-medium hover:opacity-70">
                  Read the response
                  <ArrowRight size={15} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
