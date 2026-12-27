/**
 * ConservatorClient — profile of the Conservator (CV-0001).
 *
 * The Conservator validates that works still render as made. Its
 * render_status table is empty until the validation pipeline runs, so
 * most figures start at zero: real zeros, not placeholders. Shared layout
 * lives in ./profile-kit.
 */

import Link from "@/components/Link";
import {
  ProfileHeader,
  Block,
  PanelRow,
  Panel,
  ProfileCol,
  Stat,
  RingMap,
  MoreLink,
  StatusDot,
  EmptyNote,
  TableHead,
  Timeline,
  PROFILE_GRID,
  STAT_GRID,
  formatDateShort,
  displayName,
  plural,
  toLabel,
} from "./profile-kit";
import type { Agent } from "@/lib/agents";
import type {
  ConservatorStats,
  RecentValidation,
  ConservatorRelationship,
} from "@/lib/conservator-stats";
import type { AgentConstitutionExtracts } from "@/lib/agent-constitution";

export interface ConservatorClientProps {
  agent: Agent;
  constitution: AgentConstitutionExtracts;
  stats: ConservatorStats;
  recent: RecentValidation[];
  relationships: ConservatorRelationship[];
  timeline: { date: string; label: string }[];
  registrationDate: string;
  lastAmended: string;
  totalValidationsLink: string;
}

const COLS = "md:grid-cols-[150px_minmax(180px,1fr)_130px_120px_minmax(220px,1.6fr)]";

export default function ConservatorClient({
  agent,
  constitution,
  stats,
  recent,
  relationships,
  timeline,
  registrationDate,
  lastAmended,
  totalValidationsLink,
}: ConservatorClientProps) {
  return (
    <div className="min-h-svh bg-bone text-ink">
      <ProfileHeader
        agent={agent}
        constitution={constitution}
        roleLabel="Render Integrity Agent"
        agentTypeLabel="Conservator"
        registrationDate={registrationDate}
        lastAmended={lastAmended}
        autonomyNoun="validations"
        figures={[
          `${plural(stats.worksUnderWatch, "work")} under watch`,
          plural(stats.validationsRun, "validation"),
          plural(stats.flagsRaised, "flag"),
        ]}
      />

      <Block label="Its constitution">
        <div className={PROFILE_GRID}>
          <ProfileCol label="Declared orientation" body={agent.fullConstitution.orientation} />
          <ProfileCol label="Validation tendencies" body={agent.fullConstitution.tendencies} />
          <ProfileCol label="Aversions" body={agent.fullConstitution.aversions} />
        </div>
      </Block>

      <Block
        label="Conservation activity"
        labelExtra="Since its first operation. Each line traces the last twelve months."
      >
        <div className={STAT_GRID}>
          <Stat value={stats.worksUnderWatch.toLocaleString()} label="Works under watch" spark={[]} />
          <Stat value={stats.validationsRun.toLocaleString()} label="Validations run" spark={stats.spark.validations} />
          <Stat value={stats.recoveriesApplied.toLocaleString()} label="Safe recoveries applied" spark={stats.spark.recoveries} />
          <Stat value={stats.flagsRaised.toLocaleString()} label="Flags raised" spark={stats.spark.flags} />
          <Stat
            value={stats.averageUptime != null ? `${(stats.averageUptime * 100).toFixed(1)}%` : "—"}
            label="Average uptime"
            spark={stats.spark.uptime}
            awaiting={stats.averageUptime == null}
          />
          {/* With no flag on record the count is not "0 days": there has been no incident to count from. */}
          <Stat
            value={stats.daysSinceLastIncident.toLocaleString()}
            label="Days since the last incident"
            spark={[]}
            awaiting={stats.flagsRaised === 0}
          />
          <Stat
            value={stats.contextCoverage != null ? `${(stats.contextCoverage * 100).toFixed(0)}%` : "—"}
            label="Context coverage"
            spark={stats.spark.coverage}
            awaiting={stats.contextCoverage == null}
          />
        </div>
      </Block>

      <Block label="Recent validations" right={<MoreLink href={totalValidationsLink}>All its validations</MoreLink>}>
        {recent.length === 0 ? (
          <EmptyNote>No validations recorded yet.</EmptyNote>
        ) : (
          <div>
            <TableHead cols={COLS} labels={["Status", "Work", "Output type", "Last checked", "Detail"]} />
            {recent.map((r) => (
              <Link
                key={r.workId}
                href={`/work/${r.workId}`}
                className={`block space-y-1.5 md:space-y-0 md:grid ${COLS} md:gap-x-6 md:items-center py-4 border-b border-ink/15 hover:bg-ink/[0.03] transition-colors`}
              >
                <ValidationStatus status={r.status} hasError={Boolean(r.errorMessage)} recovered={r.recoveryApplied === 1} />
                <p className="font-mono text-[13px] md:text-[14px] text-ink break-all">{r.workId}</p>
                <p className="font-mono text-[13px] text-ink/70">{r.outputType}</p>
                <span className="block font-mono text-[13px] text-ink/60">{formatDateShort(r.last_checked)}</span>
                <p className="text-[15px] leading-snug text-ink/75 break-words">{r.errorMessage || "Render verified."}</p>
              </Link>
            ))}
          </div>
        )}
      </Block>

      <PanelRow>
        <Panel label="Timeline" footerHref={`/log?agent=${agent.registryId}`} footerLabel="Its full record">
          <Timeline items={timeline} format={formatDateShort} />
        </Panel>

        <Panel label="Whose works it watches">
          {/* One color: the ring shows counts only. */}
          <RingMap
            centerLabel={`${agent.registryId}\n${agent.designation}`}
            nodes={relationships.map((r) => ({ ...r, id: r.agentId, label: r.agentId.replace(/^MNA-/, "") }))}
            colorFn={() => "#0A0A0A"}
            tooltipFn={(r) => `${displayName(r.designation, r.agentId)}: ${plural(r.count, "validation")}`}
            emptyText="No works validated yet."
          />
        </Panel>
      </PanelRow>
    </div>
  );
}

function ValidationStatus({ status, hasError, recovered }: { status: string; hasError: boolean; recovered: boolean }) {
  if (hasError && !recovered) return <StatusDot dot="bg-red-600">Flagged</StatusDot>;
  if (recovered) return <StatusDot dot="bg-amber-500">Recovered</StatusDot>;
  return <StatusDot dot="bg-emerald-600">{toLabel(status) || "Verified"}</StatusDot>;
}
