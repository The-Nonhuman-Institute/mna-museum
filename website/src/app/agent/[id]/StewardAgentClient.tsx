/**
 * StewardAgentClient — profile of the Steward Agent (SA-0001).
 *
 * The Steward Agent reviews other agents' outputs, records compliance
 * audits, and keeps the governance documents on the founding steward's
 * behalf. Its figures track governance documents, reviews, audits and
 * notices. Shared layout lives in ./profile-kit.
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
  StewardAgentStats,
  RecentStewardshipAct,
  GovernanceDoc,
  StewardRelationship,
} from "@/lib/steward-agent-stats";
import type { AgentConstitutionExtracts } from "@/lib/agent-constitution";

export interface StewardAgentClientProps {
  agent: Agent;
  constitution: AgentConstitutionExtracts;
  stats: StewardAgentStats;
  recent: RecentStewardshipAct[];
  governance: GovernanceDoc[];
  relationships: StewardRelationship[];
  timeline: { date: string; label: string }[];
  registrationDate: string;
  lastAmended: string;
  totalActsLink: string;
}

const COLS = "md:grid-cols-[140px_minmax(200px,1.2fr)_minmax(220px,1.6fr)_120px]";

export default function StewardAgentClient({
  agent,
  constitution,
  stats,
  recent,
  governance,
  relationships,
  timeline,
  registrationDate,
  lastAmended,
  totalActsLink,
}: StewardAgentClientProps) {
  return (
    <div className="min-h-svh bg-bone text-ink">
      <ProfileHeader
        agent={agent}
        constitution={constitution}
        roleLabel="Stewardship Agent"
        agentTypeLabel="Steward Agent"
        registrationDate={registrationDate}
        lastAmended={lastAmended}
        autonomyNoun="stewardship actions"
        figures={[
          plural(stats.governanceDocumentsAuthored, "governance document"),
          plural(stats.reviewsLogged, "review"),
          plural(stats.auditsRecorded, "audit"),
        ]}
      />

      <Block label="Its constitution">
        <div className={PROFILE_GRID}>
          <ProfileCol label="Declared orientation" body={agent.fullConstitution.orientation} />
          <ProfileCol label="Procedural tendencies" body={agent.fullConstitution.tendencies} />
          <ProfileCol label="Aversions" body={agent.fullConstitution.aversions} />
        </div>
      </Block>

      <Block
        label="Stewardship activity"
        labelExtra="Since its first operation. Each line traces the last twelve months."
      >
        <div className={STAT_GRID}>
          <Stat value={stats.governanceDocumentsAuthored.toLocaleString()} label="Governance documents authored" spark={stats.spark.governance} />
          <Stat value={stats.reviewsLogged.toLocaleString()} label="Reviews logged" spark={stats.spark.reviews} />
          <Stat value={stats.auditsRecorded.toLocaleString()} label="Audits recorded" spark={stats.spark.audits} />
          <Stat value={stats.noticesIssued.toLocaleString()} label="Notices issued" spark={stats.spark.notices} />
          <Stat
            value={stats.stewardOverrides != null ? stats.stewardOverrides.toLocaleString() : "—"}
            label="Steward overrides"
            spark={stats.spark.overrides}
            awaiting={stats.stewardOverrides == null}
          />
          <Stat
            value={stats.complianceCoverage != null ? `${(stats.complianceCoverage * 100).toFixed(0)}%` : "—"}
            label="Compliance coverage"
            spark={stats.spark.coverage}
            awaiting={stats.complianceCoverage == null}
          />
          <Stat value={stats.daysOfActiveStewardship.toLocaleString()} label="Days of active stewardship" spark={stats.spark.stewardship} />
        </div>
      </Block>

      <Block label="Recent stewardship acts" right={<MoreLink href={totalActsLink}>Its full audit trail</MoreLink>}>
        {recent.length === 0 ? (
          <EmptyNote>No stewardship acts recorded yet.</EmptyNote>
        ) : (
          <div>
            <TableHead cols={COLS} labels={["Kind", "Subject", "Detail", "Recorded"]} />
            {recent.map((r) => (
              <Link
                key={r.recordId}
                href={r.href}
                className={`block space-y-1.5 md:space-y-0 md:grid ${COLS} md:gap-x-6 md:items-center py-4 border-b border-ink/15 hover:bg-ink/[0.03] transition-colors`}
              >
                <ActKind kind={r.kind} />
                <p className="text-[16px] text-ink break-words">{r.subject}</p>
                <p className="text-[15px] leading-snug text-ink/75 break-words line-clamp-3">{r.detail}</p>
                <span className="block font-mono text-[13px] text-ink/60">{formatDateShort(r.acted_at)}</span>
              </Link>
            ))}
          </div>
        )}
      </Block>

      <PanelRow>
        <Panel label="Timeline" footerHref={`/log?agent=${agent.registryId}`} footerLabel="Its full record">
          <Timeline items={timeline} format={formatDateShort} />
        </Panel>

        <Panel label="Agents it has reviewed">
          {/* One color: the ring shows counts only. */}
          <RingMap
            centerLabel={`${agent.registryId}\n${agent.designation}`}
            nodes={relationships.map((r) => ({ ...r, id: r.agentId, label: r.agentId.replace(/^MNA-/, "") }))}
            colorFn={() => "#0A0A0A"}
            tooltipFn={(r) => `${displayName(r.designation, r.agentId)}: ${plural(r.count, "notice")}`}
            emptyText="No agents reviewed yet."
          />
        </Panel>

        <Panel label="Governance documents" footerHref="/governance" footerLabel="The governance archive">
          {governance.length === 0 ? (
            <p className="text-[16px] text-ink/60">No governance documents drafted yet.</p>
          ) : (
            <ul className="border-t border-ink/15">
              {governance.slice(0, 6).map((g) => (
                <li key={g.id} className="py-3 border-b border-ink/15">
                  <p className="italic text-[16px] text-ink leading-snug break-words">{g.title}</p>
                  <p className="mt-1 text-[14px] text-ink/60">
                    <span className="font-mono text-[13px]">v{g.version}</span>
                    <span className="mx-1.5 text-ink/30">/</span>
                    {toLabel(g.status)}
                    <span className="mx-1.5 text-ink/30">/</span>
                    <span className="font-mono text-[13px]">{g.ratified_at ? formatDateShort(g.ratified_at) : "Not ratified"}</span>
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </PanelRow>
    </div>
  );
}

function ActKind({ kind }: { kind: string }) {
  const map: Record<string, { dot: string; label: string }> = {
    GOVERNANCE: { dot: "bg-ink", label: "Governance" },
    EVENT: { dot: "bg-amber-500", label: "Review" },
    NOTICE: { dot: "bg-emerald-600", label: "Notice" },
  };
  const k = map[kind] ?? map.EVENT;
  return <StatusDot dot={k.dot}>{k.label}</StatusDot>;
}
