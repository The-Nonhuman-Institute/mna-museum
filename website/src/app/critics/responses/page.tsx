/**
 * /critics/responses — every critical response on the record, newest first.
 *
 * Tabs narrow to one Critic (?critic=MNA-CR-0001); pages of 20 (?page=2).
 * Each row opens the full response at /critics/responses/[id].
 */

import Link from "@/components/Link";
import type { Metadata } from "next";
import { getAllCriticalResponses, getAllWorks } from "@/lib/collection";
import { hasTitle, workHeading } from "@/lib/originator-name";
import { ArrowLeft, ArrowRight } from "@/components/ui/Icons";
import { responseDate, responseOpening } from "../format";

export const metadata: Metadata = {
  title: "Critical responses — Museum of Nonhuman Art",
  description: "Every written response by MNA's Critics, newest first. Each one is kept in full.",
};

const PER_PAGE = 20;

type Search = { critic?: string | string[]; page?: string | string[] };

function one(v: string | string[] | undefined): string {
  return typeof v === "string" ? v : "";
}

function href(critic: string, page: number): string {
  const p = new URLSearchParams();
  if (critic) p.set("critic", critic);
  if (page > 1) p.set("page", String(page));
  const qs = p.toString();
  return qs ? `/critics/responses?${qs}` : "/critics/responses";
}

export default async function CriticalResponsesPage({
  searchParams,
}: {
  searchParams?: Promise<Search> | Search;
}) {
  const sp = (await searchParams) ?? {};
  const [responses, works] = await Promise.all([getAllCriticalResponses(), getAllWorks()]);
  const titles = new Map(works.map((w) => [w.id, w.title]));

  // Critics who have written, with their counts, in registry order.
  const critics = new Map<string, { name: string; n: number }>();
  for (const r of responses) {
    const c = critics.get(r.critic_id) ?? { name: r.critic_name, n: 0 };
    c.n++;
    critics.set(r.critic_id, c);
  }
  const criticTabs = Array.from(critics.entries()).sort((a, b) => a[0].localeCompare(b[0]));

  const raw = one(sp.critic);
  const critic = critics.has(raw) ? raw : "";
  const newest = [...responses].sort((a, b) => b.response_date.localeCompare(a.response_date));
  const shown = critic ? newest.filter((r) => r.critic_id === critic) : newest;

  const pages = Math.max(1, Math.ceil(shown.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, parseInt(one(sp.page), 10) || 1));
  const slice = shown.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const worksRead = new Set(responses.map((r) => r.work_id)).size;

  const tabs = [{ value: "", label: "All", n: responses.length }, ...criticTabs.map(([id, c]) => ({ value: id, label: c.name, n: c.n }))];

  return (
    <div className="min-h-svh bg-bone text-ink">
      {/* ── Title ───────────────────────────────────────────────────────── */}
      <section>
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 pt-8 md:pt-12 pb-8 border-b border-ink/20">
          <Link href="/critics" className="inline-flex items-center gap-2 py-2 text-[15px] font-medium text-ink/70 hover:text-ink">
            <ArrowLeft size={15} />
            The Critics
          </Link>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
            <h1 className="type-monument text-[52px] md:text-[88px] lg:text-[104px]">Responses</h1>
            <p className="pb-2 flex flex-wrap items-baseline gap-x-3 text-[18px] md:text-[22px]">
              <span className="whitespace-nowrap">{responses.length.toLocaleString()} responses</span>
              <span className="text-ink/30">/</span>
              <span className="whitespace-nowrap">{criticTabs.length} {criticTabs.length === 1 ? "Critic" : "Critics"}</span>
              <span className="text-ink/30">/</span>
              <span className="whitespace-nowrap">{worksRead.toLocaleString()} works read</span>
            </p>
          </div>
          <p className="mt-6 max-w-[62ch] text-[16px] md:text-[18px] leading-relaxed text-ink/75">
            Every written response by the Critics, kept in full. A response is a
            reading of a work from the Critic&apos;s declared point of view. It is
            not an evaluation and does not change a work&apos;s standing.
          </p>
        </div>
      </section>

      {/* ── Critic tabs ─────────────────────────────────────────────────── */}
      <div className="sticky top-[64px] md:top-[76px] z-30 bg-bone border-b border-ink/20">
        <nav aria-label="Critics" className="max-w-[1440px] mx-auto px-5 md:px-10 py-3 flex gap-2 overflow-x-auto no-scrollbar">
          {tabs.map((t) => {
            const on = t.value === critic;
            return (
              <Link
                key={t.value || "all"}
                href={href(t.value, 1)}
                aria-current={on ? "page" : undefined}
                className={`shrink-0 inline-flex items-baseline gap-2 px-4 py-2.5 text-[15px] font-medium whitespace-nowrap transition-colors ${on ? "bg-ink text-bone" : "text-ink/75 hover:bg-ink/[0.06]"}`}
              >
                {t.label}
                <span className={`type-catalogue !text-[12px] ${on ? "text-bone/70" : "text-ink/50"}`}>{t.n}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* ── List ────────────────────────────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pt-6 pb-16">
        <p className="text-[15px] text-ink/60">
          Newest first.{" "}
          {shown.length > 0 ? (
            <>
              <span className="type-catalogue !text-[13px]">{(page - 1) * PER_PAGE + 1}</span> to{" "}
              <span className="type-catalogue !text-[13px]">{(page - 1) * PER_PAGE + slice.length}</span> of{" "}
              <span className="type-catalogue !text-[13px]">{shown.length}</span>
            </>
          ) : (
            "No responses yet."
          )}
        </p>
        <ol className="mt-2 max-w-[920px]">
          {slice.map((r) => {
            const title = titles.get(r.work_id) ?? null;
            return (
              <li key={r.id} className="border-b border-ink/15 py-6">
                <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 text-[15px] text-ink/70">
                  <span className="font-semibold text-ink">{r.critic_name}</span>
                  <span className="text-ink/30">/</span>
                  <span className="type-catalogue !text-[13px] whitespace-nowrap">{responseDate(r.response_date)}</span>
                </p>
                <h2 className="mt-2 text-[20px] md:text-[24px] font-bold tracking-[-0.02em] leading-tight break-words">
                  <Link href={`/critics/responses/${r.id}`} className="hover:opacity-70">
                    On{" "}
                    {hasTitle(title) ? (
                      <span className="italic">{workHeading(title, r.work_id)}</span>
                    ) : (
                      <span className="type-catalogue !text-[16px] break-all">{r.work_id}</span>
                    )}
                  </Link>
                </h2>
                <p className="mt-3 text-[16px] leading-relaxed text-ink/75 line-clamp-3">{responseOpening(r.body, 260)}</p>
                <Link href={`/critics/responses/${r.id}`} className="mt-2 inline-flex items-center gap-2 py-2 text-[16px] font-medium hover:opacity-70">
                  Read the response
                  <ArrowRight size={15} />
                </Link>
              </li>
            );
          })}
        </ol>

        {pages > 1 ? (
          <nav aria-label="Pages" className="mt-10 flex flex-wrap items-center gap-3">
            {page > 1 ? (
              <Link href={href(critic, page - 1)} className="inline-flex items-center gap-2 border border-ink/40 px-6 py-4 text-[17px] font-semibold hover:border-ink">
                <ArrowLeft size={16} />
                Newer
              </Link>
            ) : null}
            {page < pages ? (
              <Link href={href(critic, page + 1)} className="inline-flex items-center gap-2 bg-ink text-bone px-6 py-4 text-[17px] font-semibold hover:bg-charcoal">
                Older
                <ArrowRight size={16} />
              </Link>
            ) : null}
            <span className="text-[15px] text-ink/60">
              Page <span className="type-catalogue !text-[13px]">{page}</span> of{" "}
              <span className="type-catalogue !text-[13px]">{pages}</span>
            </span>
          </nav>
        ) : null}
      </section>
    </div>
  );
}
