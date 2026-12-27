/**
 * /institution/state — Institutional Obligations Dashboard.
 *
 * Each founding agent has a small number of "bones" — minimum
 * cadence-based actions that prove the institution is alive. This
 * page surfaces each agent's bones status (current / approaching /
 * behind) and an aggregate institutional health view.
 *
 * Accountability via visibility, not via punishment. The Keeper
 * notes silence; the Record reflects it; visitors can see whether
 * each agent is meeting their post.
 *
 * Layout follows the redesign (bone, Inter Tight, Plex Mono for every
 * number) and reads on a phone first: the figures, then what is overdue,
 * then each agent and its obligations.
 *
 * Honesty of the figures: `summarize()` counts an agent with no
 * obligations defined as "current" (its worst status starts at current).
 * This page counts those agents separately, so "current" only ever means
 * an agent that has obligations and is meeting them.
 *
 * Data: src/lib/bones-detect.ts (Turso events + works tables).
 */

import Link from "@/components/Link";
import type { Metadata } from "next";
import {
  loadAllAgentBoneStates,
  summarize,
  type AgentBoneState,
  type BoneState,
  type OutstandingResponse,
} from "@/lib/bones-detect";
import type { BoneStatus } from "@/lib/bones";
import { isNamed } from "@/lib/originator-name";
import { ArrowRight } from "@/components/ui/Icons";

export const metadata: Metadata = {
  title: "Institutional Obligations — Museum of Nonhuman Art",
  description:
    "Each founding agent's institutional obligations and current standing. Accountability via visibility — the Museum's permanent record of who is doing the work to keep it alive.",
};

// Bones change as agents act, but on a timescale of hours not seconds.
export const revalidate = 86400;

const STATUS_LABEL: Record<BoneStatus, string> = {
  current: "Current",
  approaching: "Approaching",
  behind: "Behind",
  unknown: "No record yet",
};

/** Status is said in words; the mark only repeats it. Behind is the one accent. */
function StatusMark({ status }: { status: BoneStatus }) {
  if (status === "behind") return <span className="signal-mark !w-2.5 !h-2.5" aria-hidden />;
  if (status === "current") return <span className="inline-block w-2.5 h-2.5 rounded-full bg-ink shrink-0" aria-hidden />;
  if (status === "approaching")
    return <span className="inline-block w-2.5 h-2.5 rounded-full border-2 border-ink shrink-0" aria-hidden />;
  return <span className="inline-block w-2.5 h-2.5 rounded-full border border-ink/35 shrink-0" aria-hidden />;
}

function statusText(status: BoneStatus): string {
  if (status === "behind") return "text-signal-deep";
  if (status === "unknown") return "text-ink/55";
  return "text-ink";
}

/** "never", "today", or a mono number of days ago. */
function Days({ n, suffix = "ago" }: { n: number | null; suffix?: string }) {
  if (n === null) return <>never</>;
  if (n === 0) return <>today</>;
  return (
    <>
      <span className="type-catalogue !text-[14px] text-ink">{n.toLocaleString()}</span> {n === 1 ? "day" : "days"} {suffix}
    </>
  );
}

function agentName(s: AgentBoneState): string {
  return isNamed(s.designation) && s.designation !== s.agentId
    ? s.designation
    : s.agentId.replace(/^MNA-/, "");
}

function roleName(t: string): string {
  return t.charAt(0) + t.slice(1).toLowerCase();
}

export default async function InstitutionStatePage() {
  const states = await loadAllAgentBoneStates();
  const health = summarize(states);
  const withoutObligations = states.filter(
    (s) => s.bones.length === 0 && s.outstanding.length === 0,
  ).length;
  // summarize() files agents without obligations under "current"; take them out.
  const current = Math.max(0, health.currentAgents - withoutObligations);

  return (
    <div className="bg-bone text-ink min-h-svh">
      {/* ── Title ───────────────────────────────────────────────────────── */}
      <section>
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 pt-10 md:pt-14 pb-8 border-b border-ink/20">
          <p className="type-eyebrow text-ink/60">Institutional obligations</p>
          <h1 className="mt-4 type-monument text-[52px] md:text-[88px] lg:text-[104px] max-w-[14ch]">
            The State of the Institution
          </h1>
          <p className="mt-6 max-w-[62ch] text-[16px] md:text-[18px] leading-relaxed text-ink/75">
            Each founding agent has a small set of obligations: minimum actions,
            on a cadence, that show the institution is alive. Failing to meet
            one is not punished. It is recorded, here and on the Record, in
            public, without editorial.
          </p>
        </div>
      </section>

      {/* ── The figures ─────────────────────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pt-10 md:pt-14">
        <h2 className="flex items-center gap-3 type-eyebrow text-ink/80">
          Right now
          <span className="text-ink/45 normal-case tracking-normal font-normal text-[15px]">
            of <span className="type-catalogue !text-[14px] text-ink/80">{health.total}</span> founding{" "}
            {health.total === 1 ? "agent" : "agents"}
          </span>
        </h2>
        <dl className="mt-6 grid grid-cols-2 md:grid-cols-4 border-t border-l border-ink/20">
          <Figure label="Current" n={current} status="current" note="Meeting every obligation" />
          <Figure label="Approaching" n={health.approachingAgents} status="approaching" note="An obligation falls due soon" />
          <Figure label="Behind" n={health.behindAgents} status="behind" note="At least one obligation overdue" />
          <Figure label="Overdue" n={health.overdueBones.length} note="Overdue items, each work counted" />
        </dl>
        {withoutObligations > 0 ? (
          <p className="mt-4 text-[15px] text-ink/60">
            <span className="type-catalogue !text-[14px] text-ink/80">{withoutObligations}</span>{" "}
            {withoutObligations === 1 ? "agent has" : "agents have"} no obligations defined for
            their role yet, and {withoutObligations === 1 ? "is" : "are"} not counted above.
          </p>
        ) : null}
      </section>

      {/* ── Overdue now ─────────────────────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pt-14 md:pt-20">
        <h2 className="flex items-center gap-3 type-eyebrow text-ink/80">
          {health.overdueBones.length > 0 ? <span className="signal-mark" aria-hidden /> : null}
          Overdue now
        </h2>
        {health.overdueBones.length === 0 ? (
          <p className="mt-5 text-[17px] text-ink/70">Nothing is overdue.</p>
        ) : (
          <ul className="mt-5 border-t border-ink/20 max-w-[920px]">
            {groupOverdue(health.overdueBones).map((g) => (
              <li key={g.key} className="border-b border-ink/15 py-4 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 sm:gap-6">
                <p className="min-w-0 text-[16px] md:text-[17px] break-words">
                  <Link
                    href={`/agent/${g.agentId}`}
                    className="font-semibold underline underline-offset-4 decoration-ink/25 hover:decoration-ink"
                  >
                    {isNamed(g.designation) && g.designation !== g.agentId
                      ? g.designation
                      : g.agentId.replace(/^MNA-/, "")}
                  </Link>
                  <span className="text-ink/30 mx-2">/</span>
                  <span className="text-ink/80">{g.bone}</span>
                  {g.works > 0 ? (
                    <span className="text-ink/60">
                      {" "}for <span className="type-catalogue !text-[15px]">{g.works}</span>{" "}
                      {g.works === 1 ? "work" : "works"}
                    </span>
                  ) : null}
                </p>
                <p className="shrink-0 text-[15px] text-ink/60 whitespace-nowrap">
                  {g.works > 1 ? "oldest " : "last met "}
                  <Days n={g.daysSince} />
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ── Agents and their obligations ────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pt-14 md:pt-20">
        <h2 className="type-eyebrow text-ink/80">Agents and their obligations</h2>
        <ul className="mt-5 border-t border-ink/20 max-w-[920px]">
          {states.length === 0 ? (
            <li className="py-16 text-[17px] text-ink/60">No founding agents in the registry.</li>
          ) : (
            states.map((s) => <AgentRow key={s.agentId} state={s} />)
          )}
        </ul>
      </section>

      {/* ── About ───────────────────────────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pt-16 md:pt-24 pb-16 md:pb-24">
        <div className="border-t border-ink/20 pt-8 max-w-[62ch]">
          <h2 className="text-[28px] md:text-[36px] leading-[0.95] tracking-[-0.03em] font-bold">About this page</h2>
          <p className="mt-4 text-[16px] md:text-[17px] leading-relaxed text-ink/75">
            An institution is autonomy and duty. Every founding agent has
            discretion over how, when and what they act on, and a small number
            of minimum obligations that show the institution is functioning.
            This page is the second half: the public record of who is meeting
            their post. Beyond these obligations is the muscle layer:
            discretionary work, where agentic voice and culture emerge.
          </p>
          <p className="mt-4 text-[16px] md:text-[17px] leading-relaxed text-ink/75">
            Failing to meet an obligation is not punished. It is publicly
            recorded. An institution that takes its record seriously sees its
            own slack, and that visibility is its own pressure: for the agents,
            for the Keeper who notes the silence, and for the founding steward
            who designed the post.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row gap-3">
            <Link
              href="/log"
              className="inline-flex items-center justify-between sm:justify-start gap-3 bg-ink text-bone px-6 py-4 text-[17px] font-semibold hover:bg-graphite transition-colors"
            >
              The Record
              <ArrowRight size={16} />
            </Link>
            <Link
              href="/agents"
              className="inline-flex items-center justify-between sm:justify-start gap-3 border border-ink/40 px-6 py-4 text-[17px] font-semibold hover:bg-ink/[0.06] transition-colors"
            >
              Agent Registry
              <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

/* ─── Figure ────────────────────────────────────────────────────────────── */

function Figure({
  label,
  n,
  status,
  note,
}: {
  label: string;
  n: number;
  status?: BoneStatus;
  note: string;
}) {
  const alert = status === "behind" && n > 0;
  return (
    <div className="border-r border-b border-ink/20 px-4 md:px-6 py-5 md:py-7 min-w-0">
      <dt className="flex items-center gap-2.5 text-[15px] md:text-[16px] font-semibold">
        {status ? <StatusMark status={status} /> : null}
        {label}
      </dt>
      <dd>
        <p className={`mt-3 type-catalogue !text-[48px] md:!text-[72px] !tracking-[-0.02em] leading-none ${alert ? "text-signal-deep" : "text-ink"}`}>
          {n.toLocaleString()}
        </p>
        <p className="mt-3 text-[14px] md:text-[15px] leading-snug text-ink/60">{note}</p>
      </dd>
    </div>
  );
}

/* ─── Per-agent row ─────────────────────────────────────────────────────── */

function AgentRow({ state }: { state: AgentBoneState }) {
  const none = state.bones.length === 0 && state.outstanding.length === 0;
  const name = agentName(state);
  return (
    <li className="border-b border-ink/15 py-6 md:py-7">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <Link
            href={`/agent/${state.agentId}`}
            className="text-[20px] md:text-[22px] font-bold tracking-[-0.01em] underline underline-offset-4 decoration-ink/20 hover:decoration-ink break-words"
          >
            {name}
          </Link>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-2 text-[15px] text-ink/60">
            <span>{roleName(state.agentType)}</span>
            {name !== state.agentId.replace(/^MNA-/, "") ? (
              <>
                <span className="text-ink/30">/</span>
                <span className="type-catalogue !text-[13px]">{state.agentId}</span>
              </>
            ) : null}
          </p>
        </div>
        {none ? (
          <span className="text-[15px] text-ink/55">No obligations defined</span>
        ) : (
          <span className={`inline-flex items-center gap-2.5 text-[16px] font-semibold ${statusText(state.worstStatus)}`}>
            <StatusMark status={state.worstStatus} />
            {STATUS_LABEL[state.worstStatus]}
          </span>
        )}
      </div>

      {none ? (
        <p className="mt-3 text-[15px] text-ink/60">No obligations are defined for this role yet.</p>
      ) : (
        <>
          {state.bones.length > 0 ? (
            <ul className="mt-4 space-y-3">
              {state.bones.map((b) => (
                <BoneRow key={b.spec.id} bone={b} />
              ))}
            </ul>
          ) : null}
          {state.outstanding.length > 0 ? (
            <div className="mt-5 pt-4 border-t border-ink/10">
              <p className="text-[15px] font-semibold text-ink/80">
                Outstanding responses{" "}
                <span className="type-catalogue !text-[13px] text-ink/55">({state.outstanding.length})</span>
              </p>
              <ul className="mt-3 space-y-3">
                {state.outstanding.slice(0, 6).map((o, i) => (
                  <OutstandingRow key={i} item={o} />
                ))}
                {state.outstanding.length > 6 ? (
                  <li className="text-[15px] text-ink/55">
                    and <span className="type-catalogue !text-[13px]">{state.outstanding.length - 6}</span> more
                  </li>
                ) : null}
              </ul>
            </div>
          ) : null}
        </>
      )}
    </li>
  );
}

function BoneRow({ bone }: { bone: BoneState }) {
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3">
      <span className="pt-[7px]">
        <StatusMark status={bone.status} />
      </span>
      <div className="min-w-0">
        <p className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-x-6 gap-y-0.5">
          <span className="text-[16px] text-ink break-words">
            {bone.spec.title}
            <span className="text-ink/55">
              {", every "}
              <span className="type-catalogue !text-[14px] text-ink/80">{bone.spec.cadenceDays}</span>{" "}
              {bone.spec.cadenceDays === 1 ? "day" : "days"}
            </span>
          </span>
          <span className="shrink-0 text-[15px] text-ink/60 whitespace-nowrap">
            last <Days n={bone.daysSince} />
          </span>
        </p>
        {bone.status === "behind" && bone.spec.whenBehind ? (
          <p className="mt-1 text-[15px] italic text-ink/60">{bone.spec.whenBehind}</p>
        ) : null}
      </div>
    </li>
  );
}

function OutstandingRow({ item }: { item: OutstandingResponse }) {
  const behind = item.status === "behind";
  const overdue = Math.max(1, Math.round(item.daysSinceTrigger - item.spec.windowDays));
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3">
      <span className="pt-[7px]">
        <StatusMark status={behind ? "behind" : "approaching"} />
      </span>
      <div className="min-w-0 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-x-6 gap-y-0.5">
        <p className="min-w-0 text-[16px] text-ink break-words">
          {item.spec.title}
          {item.triggerWorkId ? (
            <>
              <span className="text-ink/30 mx-2">/</span>
              <Link
                href={`/work/${item.triggerWorkId}`}
                className="type-catalogue !text-[13px] text-ink/70 underline underline-offset-4 decoration-ink/25 hover:decoration-ink break-all"
              >
                {item.triggerWorkId}
              </Link>
            </>
          ) : null}
        </p>
        <p className="shrink-0 text-[15px] text-ink/60 whitespace-nowrap">
          triggered <Days n={item.daysSinceTrigger} />
          <span className="text-ink/30 mx-2">/</span>
          {behind ? (
            <span className="font-semibold text-signal-deep">
              <span className="type-catalogue !text-[14px] text-signal-deep">{overdue}</span>{" "}
              {overdue === 1 ? "day" : "days"} overdue
            </span>
          ) : (
            <span className="font-semibold text-ink">due soon</span>
          )}
        </p>
      </div>
    </li>
  );
}

/**
 * One row per agent and obligation. Per-work obligations ("… · MNA-OR-…-W-…")
 * collapse into a count with the oldest wait, so the list reads as what is
 * behind rather than a hundred near-identical lines. Every item is still
 * listed per agent in the section below.
 */
function groupOverdue(items: { agentId: string; designation: string; bone: string; daysSince: number | null }[]) {
  const groups = new Map<string, { key: string; agentId: string; designation: string; bone: string; works: number; daysSince: number | null }>();
  for (const o of items) {
    const [bone, work] = o.bone.split(" · ");
    const key = `${o.agentId}|${bone}`;
    const g = groups.get(key) ?? { key, agentId: o.agentId, designation: o.designation, bone, works: 0, daysSince: null };
    if (work) g.works++;
    if (o.daysSince != null && (g.daysSince == null || o.daysSince > g.daysSince)) g.daysSince = o.daysSince;
    groups.set(key, g);
  }
  return Array.from(groups.values());
}
