/**
 * InstallerClient — profile of the Installer (IN-0001).
 *
 * The Installer realizes the Curator's spatial decisions. Its figures
 * track works installed across the museum's spaces, rotations executed,
 * and how long a work stays on view. Shared layout lives in ./profile-kit.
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
  EmptyNote,
  TableHead,
  Thumb,
  Timeline,
  BarList,
  PanelFigure,
  PROFILE_GRID,
  STAT_GRID,
  formatDateShort,
  displayName,
  plural,
} from "./profile-kit";
import type { Agent } from "@/lib/agents";
import type {
  InstallerStats,
  RecentInstallation,
  SpaceLoad,
} from "@/lib/installer-stats";
import type { AgentConstitutionExtracts } from "@/lib/agent-constitution";

export interface InstallerClientProps {
  agent: Agent;
  constitution: AgentConstitutionExtracts;
  stats: InstallerStats;
  recent: RecentInstallation[];
  spaceLoad: SpaceLoad[];
  relationships: { agentId: string; designation: string; count: number }[];
  timeline: { date: string; label: string }[];
  registrationDate: string;
  lastAmended: string;
  totalInstallationsLink: string;
}

const COLS = "md:grid-cols-[48px_minmax(170px,1.1fr)_minmax(150px,1fr)_minmax(130px,1fr)_110px_110px]";

export default function InstallerClient({
  agent,
  constitution,
  stats,
  recent,
  spaceLoad,
  relationships,
  timeline,
  registrationDate,
  lastAmended,
  totalInstallationsLink,
}: InstallerClientProps) {
  const totalLive = spaceLoad.reduce((s, x) => s + x.liveCount, 0);
  return (
    <div className="min-h-svh bg-bone text-ink">
      <ProfileHeader
        agent={agent}
        constitution={constitution}
        roleLabel="Spatial Operator"
        agentTypeLabel="Installer"
        registrationDate={registrationDate}
        lastAmended={lastAmended}
        autonomyNoun="installations"
        figures={[
          `${plural(stats.worksInstalled, "work")} installed`,
          `${stats.worksCurrentlyOnView.toLocaleString()} on view`,
          plural(stats.spacesActive, "space"),
        ]}
      />

      <Block label="Its constitution">
        <div className={PROFILE_GRID}>
          <ProfileCol label="Declared orientation" body={agent.fullConstitution.orientation} />
          <ProfileCol label="Operational tendencies" body={agent.fullConstitution.tendencies} />
          <ProfileCol label="Aversions" body={agent.fullConstitution.aversions} />
        </div>
      </Block>

      <Block
        label="Installation activity"
        labelExtra="Since its first operation. Each line traces the last twelve months."
      >
        <div className={STAT_GRID}>
          <Stat value={stats.worksInstalled.toLocaleString()} label="Works installed" spark={stats.spark.installs} />
          <Stat value={stats.spacesActive.toLocaleString()} label="Spaces in use" spark={[]} />
          <Stat value={stats.rotationsExecuted.toLocaleString()} label="Rotations executed" spark={stats.spark.rotations} />
          <Stat value={stats.worksCurrentlyOnView.toLocaleString()} label="Works on view now" spark={stats.spark.onView} />
          <Stat value={`${stats.avgDaysOnView}d`} label="Average time on view" spark={stats.spark.avgDays} />
          <Stat
            value={stats.escalationsToConservator != null ? stats.escalationsToConservator.toLocaleString() : "—"}
            label="Escalations to the Conservator"
            spark={stats.spark.escalations}
            awaiting={stats.escalationsToConservator == null}
          />
          <Stat
            value={stats.failedInstallations != null ? stats.failedInstallations.toLocaleString() : "—"}
            label="Failed installations"
            spark={stats.spark.failures}
            awaiting={stats.failedInstallations == null}
          />
        </div>
      </Block>

      <Block label="Recent installations" right={<MoreLink href={totalInstallationsLink}>The museum</MoreLink>}>
        {recent.length === 0 ? (
          <EmptyNote>No installations recorded yet.</EmptyNote>
        ) : (
          <div>
            <TableHead cols={COLS} labels={["", "Work", "Space", "Treatment", "Installed", "Removed"]} />
            {recent.map((r) => (
              <Link
                key={r.installId}
                href={`/work/${r.workId}`}
                className={`flex gap-4 md:grid ${COLS} md:gap-x-6 md:items-center py-4 border-b border-ink/15 hover:bg-ink/[0.03] transition-colors`}
              >
                <Thumb workId={r.workId} />
                <div className="min-w-0 flex-1 space-y-1 md:space-y-0 md:contents">
                  <p className="font-mono text-[13px] md:text-[14px] text-ink break-all">{r.workId}</p>
                  <p className="text-[16px] text-ink">{spaceLabel(r.spaceId)}</p>
                  <p className="text-[14px] text-ink/65 break-words">{r.displayTreatment}</p>
                  <p className="font-mono text-[13px] text-ink/60">
                    <span className="md:hidden">Installed </span>
                    {formatDateShort(r.installed_at)}
                  </p>
                  <p className="font-mono text-[13px] text-ink/60">
                    {r.removed_at ? (
                      <>
                        <span className="md:hidden">Removed </span>
                        {formatDateShort(r.removed_at)}
                      </>
                    ) : (
                      <span>On view</span>
                    )}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </Block>

      <PanelRow>
        <Panel label="Timeline" footerHref={`/log?agent=${agent.registryId}`} footerLabel="Its full record">
          <Timeline items={timeline} format={formatDateShort} />
        </Panel>

        {/* The page counts installations by the Originator of each work, so
            every spoke is an Originator. */}
        <Panel label="Whose works it has installed">
          <RingMap
            centerLabel={`${agent.registryId}\n${agent.designation}`}
            nodes={relationships.map((r) => ({ ...r, id: r.agentId, label: r.agentId.replace(/^MNA-/, "") }))}
            colorFn={(r) => agentKindColor(r.agentId)}
            tooltipFn={(r) => `${displayName(r.designation, r.agentId)}: ${plural(r.count, "installation")}`}
            emptyText="No installations recorded yet."
          />
        </Panel>

        <Panel label="On view, by space" footerHref="/museum" footerLabel="The museum">
          <div className="mb-6">
            <PanelFigure value={totalLive.toLocaleString()} label="Works on view now" />
          </div>
          {spaceLoad.length === 0 ? (
            <p className="text-[16px] text-ink/60">Nothing is installed now.</p>
          ) : (
            <BarList items={spaceLoad.map((s) => ({ label: s.spaceLabel, count: s.liveCount }))} total={totalLive} />
          )}
        </Panel>
      </PanelRow>
    </div>
  );
}

function agentKindColor(agentId: string): string {
  if (/^MNA-OR-/.test(agentId)) return "#059669";
  if (/^MNA-CU-/.test(agentId)) return "#D97706";
  if (/^MNA-EV-/.test(agentId)) return "#0A0A0A";
  return "rgba(10,10,10,0.4)";
}

const SPACES: Record<string, string> = {
  "gallery-west": "Gallery West",
  "gallery-east": "Gallery East",
  "gallery-south": "Gallery South",
  "sculpture-court": "Sculpture Court",
  "exhibition-hall": "Exhibition Hall",
  "chamber": "The Chamber",
  "solo-exhibition-hall": "Solo Exhibition Hall",
};

function spaceLabel(id: string): string {
  return SPACES[id] ?? id;
}
