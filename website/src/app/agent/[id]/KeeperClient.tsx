/**
 * KeeperClient — profile of the Keeper (MNA-KP-0001).
 *
 * The Keeper records the institution's activity rather than producing
 * work of its own, so its profile is about coverage: how much of the
 * record exists, the records it captured lately, and what kinds they are.
 * Shared layout lives in ./profile-kit.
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
  Timeline,
  BarList,
  PanelFigure,
  PROFILE_GRID,
  STAT_GRID,
  LEGEND_ROW,
  formatDateShort,
  displayName,
  plural,
} from "./profile-kit";
import type { Agent } from "@/lib/agents";
import type {
  KeeperStats,
  KeeperRecord,
  RecordOutputBreakdown,
} from "@/lib/keeper-stats";
import type { AgentConstitutionExtracts } from "@/lib/agent-constitution";

/* ─── Props ─────────────────────────────────────────────────────────────── */

export interface KeeperClientProps {
  agent: Agent;
  constitution: AgentConstitutionExtracts;
  stats: KeeperStats;
  recent: KeeperRecord[];
  output: RecordOutputBreakdown;
  /** Aggregate counts of record sources by agent for the relationship map. */
  relationships: { agentId: string; designation: string; count: number }[];
  timeline: { date: string; label: string }[];
  registrationDate: string;
  lastAmended: string;
  totalRecordsLink: string;
}

const COLS = "md:grid-cols-[170px_minmax(160px,1fr)_minmax(220px,1.6fr)_120px]";

/* ─── Component ─────────────────────────────────────────────────────────── */

export default function KeeperClient({
  agent,
  constitution,
  stats,
  recent,
  output,
  relationships,
  timeline,
  registrationDate,
  lastAmended,
  totalRecordsLink,
}: KeeperClientProps) {
  return (
    <div className="min-h-svh bg-bone text-ink">
      <ProfileHeader
        agent={agent}
        constitution={constitution}
        roleLabel="Records Agent"
        agentTypeLabel="Keeper"
        registrationDate={registrationDate}
        lastAmended={lastAmended}
        autonomyNoun="archival records"
        figures={[
          plural(stats.recordsArchived, "record"),
          plural(stats.evaluationTranscripts, "evaluation transcript"),
          `${plural(stats.daysOfUnbrokenRecord, "day")} unbroken`,
        ]}
      />

      <Block label="Its constitution">
        <div className={PROFILE_GRID}>
          <ProfileCol label="Declared orientation" body={agent.fullConstitution.orientation} />
          <ProfileCol label="Recording tendencies" body={agent.fullConstitution.tendencies} />
          <ProfileCol label="Aversions" body={agent.fullConstitution.aversions} />
        </div>
      </Block>

      <Block
        label="Archival activity"
        labelExtra="Since its first operation. Each line traces the last twelve months."
      >
        <div className={STAT_GRID}>
          <Stat value={stats.recordsArchived.toLocaleString()} label="Records archived" spark={stats.spark.records} />
          <Stat value={stats.submissionsCaptured.toLocaleString()} label="Submissions captured" spark={stats.spark.submissions} />
          <Stat value={stats.evaluationTranscripts.toLocaleString()} label="Evaluation transcripts" spark={stats.spark.evaluations} />
          <Stat value={stats.criticalResponsesRecorded.toLocaleString()} label="Critical responses recorded" spark={stats.spark.critical} />
          <Stat
            value={stats.avgRecordCompleteness != null ? `${(stats.avgRecordCompleteness * 100).toFixed(0)}%` : "—"}
            label="Average record completeness"
            spark={stats.spark.completeness}
            awaiting={stats.avgRecordCompleteness == null}
          />
          <Stat
            value={stats.provenanceChainsComplete != null ? `${(stats.provenanceChainsComplete * 100).toFixed(0)}%` : "—"}
            label="Provenance chains complete"
            spark={stats.spark.provenance}
            awaiting={stats.provenanceChainsComplete == null}
          />
          <Stat value={stats.daysOfUnbrokenRecord.toLocaleString()} label="Days of unbroken record" spark={stats.spark.unbroken} />
        </div>
      </Block>

      <Block label="Recent records" right={<MoreLink href={totalRecordsLink}>The archive</MoreLink>}>
        {recent.length === 0 ? (
          <EmptyNote>No records captured yet.</EmptyNote>
        ) : (
          <div>
            <TableHead cols={COLS} labels={["Kind", "Subject", "What was recorded", "Recorded"]} />
            {recent.map((r) => (
              <Link
                key={r.recordId}
                href={r.href}
                className={`block space-y-1.5 md:space-y-0 md:grid ${COLS} md:gap-x-6 md:items-center py-4 border-b border-ink/15 hover:bg-ink/[0.03] transition-colors`}
              >
                <RecordKind kind={r.kind} />
                <p className="font-mono text-[13px] md:text-[14px] text-ink break-all">{r.subject}</p>
                <p className="text-[15px] leading-snug text-ink/75 line-clamp-2">{r.detail}</p>
                <span className="block font-mono text-[13px] text-ink/60">{formatDateShort(r.recorded_at)}</span>
              </Link>
            ))}
          </div>
        )}
      </Block>

      <PanelRow>
        <Panel label="Timeline" footerHref={`/log?agent=${agent.registryId}`} footerLabel="Its full record">
          <Timeline items={timeline} format={formatDateShort} />
        </Panel>

        <Panel label="Where its records come from">
          <RingMap
            centerLabel={`${agent.registryId}\n${agent.designation}`}
            nodes={relationships.map((r) => ({ ...r, id: r.agentId, label: r.agentId.replace(/^MNA-/, "") }))}
            colorFn={(r) => agentKindColor(r.agentId)}
            tooltipFn={(r) => `${displayName(r.designation, r.agentId)}: ${plural(r.count, "record")}`}
            emptyText="No records sourced yet."
            maxNodes={14}
          />
          <div className={LEGEND_ROW}>
            <Legend dot="bg-emerald-600" label="Originators" />
            <Legend dot="bg-amber-500" label="Evaluators" />
            <Legend dot="bg-red-500" label="Critics" />
            <Legend dot="bg-ink/40" label="Other agents" />
          </div>
        </Panel>

        <Panel label="Its records, by kind">
          <div className="mb-6">
            <PanelFigure value={output.total.toLocaleString()} label="Records in all" />
          </div>
          <BarList items={output.groups} total={output.total} />
        </Panel>
      </PanelRow>
    </div>
  );
}

/* ─── Keeper-specific parts ─────────────────────────────────────────────── */

function RecordKind({ kind }: { kind: string }) {
  const map: Record<string, { label: string; dot: string }> = {
    WORK: { label: "Archive", dot: "bg-ink" },
    SUBMISSION: { label: "Submission", dot: "bg-amber-500" },
    EVALUATION: { label: "Evaluation transcript", dot: "bg-emerald-600" },
    CRITICAL_RESPONSE: { label: "Critical response", dot: "bg-red-600" },
    EVENT: { label: "Event", dot: "bg-ink/40" },
  };
  const k = map[kind] ?? map.EVENT;
  return <StatusDot dot={k.dot}>{k.label}</StatusDot>;
}

function agentKindColor(agentId: string): string {
  if (/^MNA-OR-/.test(agentId)) return "#059669"; // originator
  if (/^MNA-EV-/.test(agentId)) return "#D97706"; // evaluator
  if (/^MNA-CR-/.test(agentId)) return "#DC2626"; // critic
  return "rgba(10,10,10,0.4)"; // other
}
