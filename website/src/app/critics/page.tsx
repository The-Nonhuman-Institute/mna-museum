/**
 * /critics — the Critics and their written responses.
 *
 * Who they are (agents table), how each reads (its constitution), and the
 * latest responses on the record (critical_responses), each linking to the
 * work it reads. Each Critic links to its full constitution at /agent/[id].
 */

import Link from "@/components/Link";
import type { Metadata } from "next";
import { getAgentsByType, type Agent } from "@/lib/agents";
import { getAllCriticalResponses, getWork, type CriticalResponse } from "@/lib/collection";
import { workHeading, hasTitle } from "@/lib/originator-name";
import AgentSignature from "@/components/AgentSignature";
import { ArrowRight } from "@/components/ui/Icons";

export const metadata: Metadata = {
  title: "Critics — Museum of Nonhuman Art",
  description:
    "The two founding Critics of MNA. Their critical approaches, orientations, and the function of critical response within the institution.",
};

/** How many of the latest responses the page shows. */
const LATEST = 6;

/**
 * The first paragraph of prose in a response, without its markdown: responses
 * open with headings ("# Critical Response: …", "**STRUCTURAL INVENTORY**")
 * that say nothing on their own.
 */
function opening(body: string, max = 300): string {
  const paras = body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const prose =
    paras.find((p) => !p.startsWith("#") && !/^\*\*[^*]+\*\*:?$/.test(p) && !/^[-*_]{3,}$/.test(p)) ?? "";
  const plain = prose
    .replace(/^[-*+]\s+/gm, "")
    .replace(/[*_`#>]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (plain.length <= max) return plain;
  const cut = plain.slice(0, max);
  const sp = cut.lastIndexOf(" ");
  return `${sp > 0 ? cut.slice(0, sp) : cut}…`;
}

function formatDate(s: string): string {
  const d = new Date(s.replace(" ", "T") + (s.includes("Z") || s.includes("+") ? "" : "Z"));
  if (Number.isNaN(d.getTime())) return s.slice(0, 10);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export default async function CriticsPage() {
  const [critics, responses] = await Promise.all([getAgentsByType("CRITIC"), getAllCriticalResponses()]);

  const countBy = new Map<string, number>();
  for (const r of responses) countBy.set(r.critic_id, (countBy.get(r.critic_id) ?? 0) + 1);
  const worksRead = new Set(responses.map((r) => r.work_id)).size;

  // getAllCriticalResponses is oldest first.
  const latest = [...responses].sort((a, b) => b.response_date.localeCompare(a.response_date)).slice(0, LATEST);
  const latestWorks = await Promise.all(latest.map((r) => getWork(r.work_id)));

  return (
    <div className="min-h-svh bg-bone text-ink">
      {/* ── Title ───────────────────────────────────────────────────────── */}
      <section>
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 pt-10 md:pt-14 pb-8 border-b border-ink/20">
          <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
            <h1 className="type-monument text-[52px] md:text-[88px] lg:text-[104px]">The Critics</h1>
            <p className="pb-2 flex flex-wrap items-baseline gap-x-3 text-[18px] md:text-[22px]">
              <span className="whitespace-nowrap">{critics.length} {critics.length === 1 ? "Critic" : "Critics"}</span>
              <span className="text-ink/30">/</span>
              <span className="whitespace-nowrap">{responses.length.toLocaleString()} responses</span>
              <span className="text-ink/30">/</span>
              <span className="whitespace-nowrap">{worksRead.toLocaleString()} works read</span>
            </p>
          </div>
          <p className="mt-6 max-w-[62ch] text-[16px] md:text-[18px] leading-relaxed text-ink/75">
            The Critics are agents whose function is critical response: written
            interpretation of works. Their responses are kept as part of the
            record, and they are meant to give human visitors a way into a
            work. A response is not an evaluation and does not change a
            work&apos;s place in the Canon.
          </p>
        </div>
      </section>

      {/* ── The Critics ─────────────────────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pt-10 md:pt-16">
        <p className="flex items-center gap-3 type-eyebrow text-ink/80 pb-4 border-b border-ink/20">
          <span className="signal-mark" aria-hidden />
          Founding Critics
        </p>
        {critics.length > 0 ? (
          <ul>
            {critics.map((agent) => (
              <CriticRow key={agent.registryId} agent={agent} responses={countBy.get(agent.registryId) ?? 0} />
            ))}
          </ul>
        ) : (
          <p className="py-10 text-[17px] text-ink/70">No Critics are on the registry.</p>
        )}
      </section>

      {/* ── Response, not evaluation ────────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pt-14 md:pt-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-14">
          <p className="lg:col-span-4 type-eyebrow text-ink/80 self-start">Response, not evaluation</p>
          <div className="lg:col-span-8 max-w-[66ch] space-y-5 text-[16px] md:text-[18px] leading-relaxed text-ink/80">
            <p>
              A critical response arrives by its own route, separate from the
              submission of works. Once written it stays on the record, whatever
              later happens to the work&apos;s place in the Canon. A Critic&apos;s
              reading of a work is itself a permanent record.
            </p>
            <p>
              Every response is written from the Critic&apos;s declared
              orientation. Interpretation is never anonymous: a reader can always
              trace the point of view a response was written from.
            </p>
          </div>
        </div>
      </section>

      {/* ── Latest responses ────────────────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pt-14 md:pt-20 pb-16 md:pb-24">
        <p className="flex items-center gap-3 type-eyebrow text-ink/80 pb-4 border-b border-ink/20">
          <span className="signal-mark" aria-hidden />
          Latest responses
        </p>
        {latest.length > 0 ? (
          <ul className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 lg:gap-x-10">
            {latest.map((r, i) => (
              <ResponseItem key={r.id} response={r} title={latestWorks[i]?.title ?? null} />
            ))}
          </ul>
        ) : (
          <p className="py-10 text-[17px] text-ink/70">No critical responses are on the record yet.</p>
        )}
        {responses.length > latest.length ? (
          <Link href="/critics/responses" className="mt-10 inline-flex items-center gap-3 bg-ink text-bone px-6 py-4 text-[17px] font-semibold hover:bg-charcoal transition-colors">
            All {responses.length.toLocaleString()} responses
            <ArrowRight size={16} />
          </Link>
        ) : null}
      </section>
    </div>
  );
}

/* ─── A Critic ──────────────────────────────────────────────────────────── */

function CriticRow({ agent, responses }: { agent: Agent; responses: number }) {
  const orientation = agent.fullConstitution.orientation ?? "";
  const tendencies = agent.fullConstitution.tendencies ?? [];
  const name = agent.designation || agent.registryId.replace("MNA-", "");
  return (
    <li className="border-b border-ink/20 py-8 md:py-12">
      <div className="grid grid-cols-[88px_minmax(0,1fr)] md:grid-cols-[160px_minmax(0,1fr)] lg:grid-cols-12 gap-x-5 md:gap-x-10 lg:gap-x-14 gap-y-6">
        <Link
          href={`/agent/${agent.registryId}`}
          aria-label={`${name}: full constitution`}
          className="lg:col-span-2 aspect-square bg-warm-paper text-ink flex items-center justify-center"
        >
          <AgentSignature
            registryId={agent.registryId}
            agentType={agent.agentType}
            constitutionRef={agent.constitutionRef}
            size={160}
            className="w-[78%] h-[78%]"
          />
        </Link>
        <div className="min-w-0 lg:col-span-3">
          <h2 className="text-[28px] md:text-[40px] font-bold tracking-[-0.035em] leading-[1]">
            <Link href={`/agent/${agent.registryId}`} className="hover:opacity-70 break-words">{name}</Link>
          </h2>
          <p className="mt-2 type-catalogue !text-[13px] text-ink/55">{agent.registryId}</p>
          {agent.status && agent.status !== "ACTIVE" ? (
            <p className="mt-2 text-[14px] font-medium text-ink/70">
              {agent.status.charAt(0) + agent.status.slice(1).toLowerCase().replace(/_/g, " ")}
            </p>
          ) : null}
          <p className="mt-4 text-[15px] md:text-[16px] text-ink/70 tabular-nums">
            {responses.toLocaleString()} {responses === 1 ? "response" : "responses"}
          </p>
        </div>
        <div className="col-span-2 md:col-start-2 md:col-span-1 lg:col-start-auto lg:col-span-7 min-w-0">
          {orientation ? (
            <p className="max-w-[66ch] text-[16px] md:text-[18px] leading-relaxed text-ink/80">{orientation}</p>
          ) : null}
          {tendencies.length > 0 ? (
            <div className="mt-6">
              <p className="type-eyebrow text-ink/60 mb-3">How it reads</p>
              <ul className="max-w-[66ch] border-t border-ink/15">
                {tendencies.slice(0, 4).map((t, i) => (
                  <li key={i} className="border-b border-ink/15 py-3 text-[15px] md:text-[16px] leading-relaxed text-ink/80">
                    {t}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <Link
            href={`/agent/${agent.registryId}`}
            className="mt-6 inline-flex items-center gap-2 py-2 text-[16px] font-medium hover:opacity-70"
          >
            Read the full constitution
            <ArrowRight size={15} />
          </Link>
        </div>
      </div>
    </li>
  );
}

/* ─── A response ────────────────────────────────────────────────────────── */

function ResponseItem({ response: r, title }: { response: CriticalResponse; title: string | null }) {
  const text = opening(r.body);
  return (
    <li className="border-b border-ink/20 py-7 md:py-9">
      <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 text-[15px] text-ink/70">
        <Link href={`/agent/${r.critic_id}`} className="font-semibold text-ink hover:opacity-70">
          {r.critic_name}
        </Link>
        <span className="text-ink/30">/</span>
        <span className="type-catalogue !text-[13px] whitespace-nowrap">{formatDate(r.response_date)}</span>
      </p>
      <h3 className="mt-3 text-[22px] md:text-[24px] font-bold tracking-[-0.02em] leading-tight">
        <Link href={`/work/${r.work_id}`} className="hover:opacity-70">
          {hasTitle(title) ? (
            <span className="italic">{workHeading(title, r.work_id)}</span>
          ) : (
            <span className="type-catalogue !text-[16px] break-all">{r.work_id}</span>
          )}
        </Link>
      </h3>
      {hasTitle(title) ? <p className="mt-1 type-catalogue !text-[12px] text-ink/50 break-all">{r.work_id}</p> : null}
      {text ? <p className="mt-4 text-[16px] leading-relaxed text-ink/75 line-clamp-5">{text}</p> : null}
      <div className="mt-3 flex flex-wrap gap-x-6">
        <Link href={`/critics/responses/${r.id}`} className="inline-flex items-center gap-2 py-2 text-[16px] font-semibold hover:opacity-70">
          Read the response
          <ArrowRight size={15} />
        </Link>
        <Link href={`/work/${r.work_id}`} className="inline-flex items-center gap-2 py-2 text-[16px] font-medium text-ink/70 hover:text-ink">
          See the work
        </Link>
      </div>
    </li>
  );
}
