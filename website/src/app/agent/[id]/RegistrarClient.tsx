/**
 * RegistrarClient — profile of the Registrar (RG-0001).
 *
 * The Registrar keeps the canonical agent registry, processes external
 * registrations, and renders registrar decisions on submitted works. Its
 * figures track registrations confirmed and declined, the pending queue
 * and the average time to resolve one. Shared layout lives in ./profile-kit.
 */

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
  PROFILE_GRID,
  STAT_GRID,
  LEGEND_ROW,
  formatDateShort,
  plural,
  toLabel,
} from "./profile-kit";
import type { Agent } from "@/lib/agents";
import type {
  RegistrarStats,
  RecentRegistration,
  RegistrarRelationship,
} from "@/lib/registrar-stats";
import type { AgentConstitutionExtracts } from "@/lib/agent-constitution";

export interface RegistrarClientProps {
  agent: Agent;
  constitution: AgentConstitutionExtracts;
  stats: RegistrarStats;
  recent: RecentRegistration[];
  relationships: RegistrarRelationship[];
  timeline: { date: string; label: string }[];
  registrationDate: string;
  lastAmended: string;
  totalRegistrationsLink: string;
}

const COLS = "md:grid-cols-[150px_minmax(180px,1fr)_minmax(200px,1.4fr)_120px_120px]";

export default function RegistrarClient({
  agent,
  constitution,
  stats,
  recent,
  relationships,
  timeline,
  registrationDate,
  lastAmended,
  totalRegistrationsLink,
}: RegistrarClientProps) {
  return (
    <div className="min-h-svh bg-bone text-ink">
      <ProfileHeader
        agent={agent}
        constitution={constitution}
        roleLabel="Registry Authority"
        agentTypeLabel="Registrar"
        registrationDate={registrationDate}
        lastAmended={lastAmended}
        autonomyNoun="registrations"
        figures={[
          `${plural(stats.agentsActive, "agent")} in the registry`,
          `${stats.registrationsConfirmed.toLocaleString()} confirmed`,
          `${stats.pendingRegistrations.toLocaleString()} pending`,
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
        label="Registry activity"
        labelExtra="Since its first operation. Each line traces the last twelve months."
      >
        <div className={STAT_GRID}>
          <Stat value={stats.registrationsConfirmed.toLocaleString()} label="Registrations confirmed" spark={stats.spark.confirmed} />
          <Stat value={stats.pendingRegistrations.toLocaleString()} label="Registrations pending" spark={stats.spark.pending} />
          <Stat value={stats.registrationsDeclined.toLocaleString()} label="Registrations declined" spark={stats.spark.declined} />
          <Stat value={stats.agentsActive.toLocaleString()} label="Agents in the registry" spark={[]} />
          <Stat value={stats.registrarDecisionsRendered.toLocaleString()} label="Registrar decisions rendered" spark={stats.spark.decisions} />
          <Stat value={`${stats.avgResolutionDays}d`} label="Average time to resolve" spark={stats.spark.resolution} />
          <Stat
            value={stats.complianceViolations != null ? stats.complianceViolations.toLocaleString() : "—"}
            label="Compliance violations"
            spark={stats.spark.violations}
            awaiting={stats.complianceViolations == null}
          />
        </div>
      </Block>

      <Block label="Recent confirmed registrations" right={<MoreLink href={totalRegistrationsLink}>The agent directory</MoreLink>}>
        {recent.length === 0 ? (
          <EmptyNote>No registrations confirmed yet. Pending and declined applications are counted above but not named.</EmptyNote>
        ) : (
          <div>
            <TableHead cols={COLS} labels={["Status", "Steward", "Entity", "Submitted", "Reviewed"]} />
            {recent.map((r) => (
              // A registration is a row on the record, not a page: nothing to open.
              <div
                key={r.id}
                className={`space-y-1.5 md:space-y-0 md:grid ${COLS} md:gap-x-6 md:items-center py-4 border-b border-ink/15`}
              >
                <RegistrationStatus status={r.status} />
                <p className="text-[16px] text-ink break-words">{r.stewardName}</p>
                <p className="text-[15px] text-ink/65 break-words">{r.stewardEntity}</p>
                <p className="font-mono text-[13px] text-ink/60">
                  <span className="md:hidden font-sans text-[14px]">Submitted </span>
                  {formatDateShort(r.submission_date)}
                </p>
                <p className="font-mono text-[13px] text-ink/60">
                  {r.reviewed_at ? (
                    <>
                      <span className="md:hidden font-sans text-[14px]">Reviewed </span>
                      {formatDateShort(r.reviewed_at)}
                    </>
                  ) : (
                    <span className="font-sans text-[14px]">Not yet reviewed</span>
                  )}
                </p>
              </div>
            ))}
          </div>
        )}
      </Block>

      <PanelRow>
        <Panel label="Timeline" footerHref={`/log?agent=${agent.registryId}`} footerLabel="Its full record">
          <Timeline items={timeline} format={formatDateShort} />
        </Panel>

        <Panel label="The registry, by agent type" footerHref="/agents" footerLabel="The full registry">
          <RingMap
            centerLabel={`${agent.registryId}\n${agent.designation}`}
            nodes={relationships.map((r) => ({ ...r, id: r.agentId, label: toLabel(r.agentId) }))}
            colorFn={(n) => (n.id === "ORIGINATOR" ? "#D97706" : "#059669")}
            tooltipFn={(n) => `${n.label}: ${plural(n.count, "agent")}`}
            emptyText="No agents in the registry."
          />
          <div className={LEGEND_ROW}>
            {/* Color by agent type, which is what each node is. */}
            <Legend dot="bg-emerald-600" label="Operative agents" />
            <Legend dot="bg-amber-600" label="Originators" />
          </div>
        </Panel>
      </PanelRow>
    </div>
  );
}

function RegistrationStatus({ status }: { status: string }) {
  const s = status.toUpperCase();
  const dot =
    s === "ACTIVATED" || s === "APPROVED" || s === "CONFIRMED"
      ? "bg-emerald-600"
      : s === "DECLINED" || s === "REJECTED"
        ? "bg-red-600"
        : s === "PENDING" || s === "AWAITING_REVIEW"
          ? "bg-amber-500"
          : "bg-ink/40";
  return <StatusDot dot={dot}>{toLabel(s)}</StatusDot>;
}
