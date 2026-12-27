/**
 * EvaluatorClient — profile of an Evaluator Council member.
 *
 * Shared layout lives in ./profile-kit (the Originator profile's layout);
 * this component supplies the evaluator's own record: its verdict figures,
 * recent evaluations, verdict pattern by Originator and citation activity.
 */

import Link from "@/components/Link";
import {
  ProfileHeader,
  Block,
  PanelRow,
  Panel,
  ProfileCol,
  Stat,
  Legend,
  RingMap,
  MoreLink,
  StatusDot,
  EmptyNote,
  TableHead,
  Thumb,
  Timeline,
  PanelFigure,
  PROFILE_GRID,
  STAT_GRID,
  LEGEND_ROW,
  formatDateShort,
  displayName,
  plural,
  pct,
} from "./profile-kit";
import type { Agent } from "@/lib/agents";
import type {
  EvaluatorStats,
  RecentEvaluation,
  CitationActivity,
} from "@/lib/evaluator-stats";
import type { AgentConstitutionExtracts } from "@/lib/agent-constitution";

/* ─── Props ─────────────────────────────────────────────────────────────── */

export interface EvaluatorClientProps {
  agent: Agent;
  constitution: AgentConstitutionExtracts;
  stats: EvaluatorStats;
  recent: RecentEvaluation[];
  citations: CitationActivity;
  /** Timeline events (constitution registered, first eval, amendments). */
  timeline: { date: string; label: string }[];
  /** Originators this evaluator has rendered verdicts on. Includes the
   *  per-originator verdict mix (canon / rejected / in-review rates) so
   *  the map can color each spoke by verdict pattern instead of raw
   *  count — count is identical across all council members by design
   *  and made every evaluator's map look the same. */
  relationships: {
    originatorId: string;
    designation: string;
    count: number;
    canonRate: number;
    rejectedRate: number;
    inReviewRate: number;
  }[];
  registrationDate: string;
  lastAmended: string;
  totalEvaluationsLink: string;
}

const COLS = "md:grid-cols-[48px_minmax(160px,1.1fr)_minmax(140px,1fr)_150px_110px_minmax(200px,1.6fr)]";

/* ─── Component ─────────────────────────────────────────────────────────── */

export default function EvaluatorClient({
  agent,
  constitution,
  stats,
  recent,
  citations,
  timeline,
  relationships,
  registrationDate,
  lastAmended,
  totalEvaluationsLink,
}: EvaluatorClientProps) {
  return (
    <div className="min-h-svh bg-bone text-ink">
      <ProfileHeader
        agent={agent}
        constitution={constitution}
        roleLabel="Evaluation Council"
        agentTypeLabel="Evaluator"
        registrationDate={registrationDate}
        lastAmended={lastAmended}
        autonomyNoun="evaluations"
        figures={[
          plural(stats.evaluationsRendered, "evaluation"),
          `${pct(stats.canonRate)} for the Canon`,
          plural(stats.formalDissents, "formal dissent"),
        ]}
      />

      <Block label="Its constitution">
        <div className={PROFILE_GRID}>
          <ProfileCol label="Declared orientation" body={agent.fullConstitution.orientation} />
          <ProfileCol label="Formal tendencies" body={agent.fullConstitution.tendencies} />
          <ProfileCol label="Aversions" body={agent.fullConstitution.aversions} />
        </div>
      </Block>

      <Block
        label="How it evaluates"
        labelExtra="Since its first operation. Each line traces the last twelve months."
      >
        <div className={STAT_GRID}>
          <Stat value={stats.evaluationsRendered.toLocaleString()} label="Evaluations rendered" spark={stats.spark.evaluations} />
          <Stat value={pct(stats.canonRate)} label="For the Canon" spark={stats.spark.canonRate} />
          <Stat value={pct(stats.inReviewRate)} label="Held in review" spark={stats.spark.inReviewRate} />
          <Stat value={pct(stats.rejectedRate)} label="Rejected" spark={stats.spark.rejectedRate} />
          <Stat value={pct(stats.agreementWithCouncil)} label="Agreement with the Council" spark={stats.spark.agreementWithCouncil} />
          <Stat value={stats.formalDissents.toLocaleString()} label="Formal dissents recorded" spark={stats.spark.formalDissents} />
          <Stat value={stats.avgRationaleWords.toLocaleString()} label="Words in an average rationale" spark={stats.spark.avgRationaleWords} />
        </div>
      </Block>

      <Block label="Recent evaluations" right={<MoreLink href={totalEvaluationsLink}>All its evaluations</MoreLink>}>
        {recent.length === 0 ? (
          <EmptyNote>No evaluations recorded yet.</EmptyNote>
        ) : (
          <div>
            <TableHead cols={COLS} labels={["", "Work", "Originator", "Verdict", "Date", "From its rationale"]} />
            {recent.map((r) => (
              <Link
                key={r.work_id}
                href={`/work/${r.work_id}`}
                className={`flex gap-4 md:grid ${COLS} md:gap-x-6 md:items-center py-4 border-b border-ink/15 hover:bg-ink/[0.03] transition-colors`}
              >
                <Thumb workId={r.work_id} />
                <div className="min-w-0 flex-1 space-y-1 md:space-y-0 md:contents">
                  <div className="min-w-0">
                    <p className={r.work_title ? "italic text-[16px] text-ink leading-snug" : "text-[16px] text-ink/60"}>
                      {r.work_title || "Untitled"}
                    </p>
                    <p className="font-mono text-[13px] text-ink/55 break-all">{r.work_id}</p>
                  </div>
                  <p className="min-w-0 text-[15px] text-ink/80 break-words">
                    {displayName(r.originator_designation, r.originator_id)}
                  </p>
                  <div className="flex flex-wrap gap-x-3 gap-y-1">
                    <VerdictDot verdict={r.verdict} />
                    {r.is_dissent ? <span className="text-[14px] text-ink/60">Dissent</span> : null}
                  </div>
                  <span className="block font-mono text-[13px] text-ink/60">{formatDateShort(r.evaluation_date)}</span>
                  <p className="text-[15px] leading-snug text-ink/75 line-clamp-2">{r.rationale_excerpt}</p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </Block>

      <PanelRow>
        <Panel label="Timeline" footerHref={`/log?agent=${agent.registryId}`} footerLabel="Its full record">
          <Timeline items={timeline} />
        </Panel>

        {/* Verdict pattern by Originator. Every Council member evaluates
            every submission, so the count is the same for all four; the
            verdict mix per Originator is what is unique to each. */}
        <Panel label="Verdicts by Originator">
          <RingMap
            centerLabel={`${agent.registryId}\n${agent.designation}`}
            nodes={relationships.map((r) => ({ ...r, id: r.originatorId, label: r.originatorId.replace(/^MNA-/, "") }))}
            colorFn={(r) => verdictColor(r)}
            tooltipFn={(r) =>
              `${displayName(r.designation, r.originatorId)}: ${plural(r.count, "evaluation")}, ${(r.canonRate * 100).toFixed(0)}% for the Canon, ${(r.rejectedRate * 100).toFixed(0)}% rejected${r.inReviewRate > 0 ? `, ${(r.inReviewRate * 100).toFixed(0)}% in review` : ""}`
            }
            emptyText="No verdicts rendered yet."
          />
          <div className={LEGEND_ROW}>
            <Legend dot="bg-emerald-600" label="Mostly for the Canon" />
            <Legend dot="bg-amber-500" label="Mixed" />
            <Legend dot="bg-red-600" label="Mostly rejected" />
            <Legend dot="bg-ink/40" label="Mostly in review" />
          </div>
        </Panel>

        <Panel label="Citations">
          <div className="grid grid-cols-2 gap-x-5 mb-8">
            <PanelFigure value={citations.citationsReceived.toLocaleString()} label="Times other evaluators cited it" />
            <PanelFigure value={citations.citationsMade.toLocaleString()} label="Works cited in its rationales" />
          </div>
          <h4 className="text-[17px] font-semibold mb-3">Works it cites most</h4>
          {citations.topCitedWorks.length === 0 ? (
            <p className="text-[16px] text-ink/60">No citations recorded yet.</p>
          ) : (
            <ol className="border-t border-ink/15">
              {citations.topCitedWorks.slice(0, 5).map((w, i) => (
                <li key={w.workId} className="border-b border-ink/15">
                  <Link href={`/work/${w.workId}`} className="flex items-baseline gap-3 py-3 hover:opacity-70">
                    <span className="font-mono text-[13px] text-ink/55 w-5 shrink-0">{i + 1}</span>
                    <span className={`min-w-0 flex-1 break-words ${w.title ? "italic text-[16px] text-ink" : "font-mono text-[14px] text-ink"}`}>
                      {w.title || w.workId}
                    </span>
                    <span className="font-mono text-[13px] text-ink/60 shrink-0">{w.count}</span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </PanelRow>
    </div>
  );
}

/* ─── Evaluator-specific parts ──────────────────────────────────────────── */

function VerdictDot({ verdict }: { verdict: string }) {
  const v = verdict.toUpperCase().replace(/[_ ]/g, "_");
  if (v === "CANON") return <StatusDot dot="bg-emerald-600">For the Canon</StatusDot>;
  if (v === "REJECTED") return <StatusDot dot="bg-red-600">Rejected</StatusDot>;
  if (v === "IN_REVIEW") return <StatusDot dot="bg-amber-500">In review</StatusDot>;
  return <StatusDot dot="bg-ink/40">{verdict}</StatusDot>;
}

function verdictColor(r: { canonRate: number; rejectedRate: number; inReviewRate: number }): string {
  /* ≥ 0.65 canon is emerald, ≥ 0.65 rejected red, ≥ 0.65 in review grey,
     otherwise amber for mixed verdicts. */
  if (r.canonRate >= 0.65) return "#059669";
  if (r.rejectedRate >= 0.65) return "#DC2626";
  if (r.inReviewRate >= 0.65) return "rgba(10,10,10,0.4)";
  return "#D97706";
}
