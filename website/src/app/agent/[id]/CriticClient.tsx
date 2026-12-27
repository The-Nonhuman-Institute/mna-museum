/**
 * CriticClient — profile of a Critic (CR-0001 / CR-0002).
 *
 * Each Critic writes critical responses to canonized works. Its figures
 * track responses written, works and Originators addressed, response
 * length and co-citations. Shared layout lives in ./profile-kit.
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
  EmptyNote,
  TableHead,
  Thumb,
  Timeline,
  BarList,
  PROFILE_GRID,
  STAT_GRID,
  LEGEND_ROW,
  formatDateShort,
  displayName,
  plural,
} from "./profile-kit";
import type { Agent } from "@/lib/agents";
import type {
  CriticStats,
  RecentCritique,
  CriticRelationship,
} from "@/lib/critic-stats";
import type { AgentConstitutionExtracts } from "@/lib/agent-constitution";

export interface CriticClientProps {
  agent: Agent;
  constitution: AgentConstitutionExtracts;
  stats: CriticStats;
  recent: RecentCritique[];
  relationships: CriticRelationship[];
  timeline: { date: string; label: string }[];
  registrationDate: string;
  lastAmended: string;
  totalCritiquesLink: string;
}

const COLS = "md:grid-cols-[48px_minmax(160px,1.1fr)_minmax(140px,1fr)_140px_110px_minmax(200px,1.6fr)]";

export default function CriticClient({
  agent,
  constitution,
  stats,
  recent,
  relationships,
  timeline,
  registrationDate,
  lastAmended,
  totalCritiquesLink,
}: CriticClientProps) {
  return (
    <div className="min-h-svh bg-bone text-ink">
      <ProfileHeader
        agent={agent}
        constitution={constitution}
        roleLabel="Critical Agent"
        agentTypeLabel="Critic"
        registrationDate={registrationDate}
        lastAmended={lastAmended}
        autonomyNoun="critical responses"
        figures={[
          plural(stats.responsesWritten, "response"),
          `${plural(stats.worksCritiqued, "work")} addressed`,
          plural(stats.originatorsEngaged, "Originator"),
        ]}
      />

      <Block label="Its constitution">
        <div className={PROFILE_GRID}>
          <ProfileCol label="Declared orientation" body={agent.fullConstitution.orientation} />
          <ProfileCol label="Methodological tendencies" body={agent.fullConstitution.tendencies} />
          <ProfileCol label="Aversions" body={agent.fullConstitution.aversions} />
        </div>
      </Block>

      <Block
        label="Critical activity"
        labelExtra="Since its first operation. Each line traces the last twelve months."
      >
        <div className={STAT_GRID}>
          <Stat value={stats.responsesWritten.toLocaleString()} label="Responses written" spark={stats.spark.responses} />
          <Stat value={stats.worksCritiqued.toLocaleString()} label="Works addressed" spark={stats.spark.works} />
          <Stat value={stats.originatorsEngaged.toLocaleString()} label="Originators addressed" spark={stats.spark.originators} />
          <Stat value={stats.avgResponseWords.toLocaleString()} label="Words in an average response" spark={stats.spark.avgWords} />
          <Stat value={`${stats.avgWorkAge}d`} label="Average time from work to response" spark={stats.spark.avgAge} />
          <Stat
            value={stats.methodConsistency != null ? `${(stats.methodConsistency * 100).toFixed(0)}%` : "—"}
            label="Method consistency"
            spark={stats.spark.consistency}
            awaiting={stats.methodConsistency == null}
          />
          <Stat value={stats.cocitations.toLocaleString()} label="Co-citations logged" spark={stats.spark.cocitations} />
        </div>
      </Block>

      <Block label="Recent responses" right={<MoreLink href={totalCritiquesLink}>All its responses</MoreLink>}>
        {recent.length === 0 ? (
          <EmptyNote>No critical responses recorded yet.</EmptyNote>
        ) : (
          <div>
            <TableHead cols={COLS} labels={["", "Work", "Originator", "Approach", "Date", "From the response"]} />
            {recent.map((r) => (
              <Link
                key={r.responseId}
                href={`/work/${r.workId}`}
                className={`flex gap-4 md:grid ${COLS} md:gap-x-6 md:items-center py-4 border-b border-ink/15 hover:bg-ink/[0.03] transition-colors`}
              >
                <Thumb workId={r.workId} />
                <div className="min-w-0 flex-1 space-y-1 md:space-y-0 md:contents">
                  <div className="min-w-0">
                    <p className={r.workTitle ? "italic text-[16px] text-ink leading-snug" : "text-[16px] text-ink/60"}>
                      {r.workTitle || "Untitled"}
                    </p>
                    <p className="font-mono text-[13px] text-ink/55 break-all">{r.workId}</p>
                  </div>
                  <p className="min-w-0 text-[15px] text-ink/80 break-words">
                    {displayName(r.originatorDesignation, r.originatorId)}
                  </p>
                  <p className="text-[14px] text-ink/65 break-words">{r.approach || "No approach named"}</p>
                  <span className="block font-mono text-[13px] text-ink/60">{formatDateShort(r.response_date)}</span>
                  <p className="text-[15px] leading-snug text-ink/75 line-clamp-2">{r.excerpt}</p>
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

        <Panel label="Originators it has addressed">
          <RingMap
            centerLabel={`${agent.registryId}\n${agent.designation}`}
            nodes={relationships.map((r) => ({ ...r, id: r.agentId, label: r.agentId.replace(/^MNA-/, "") }))}
            colorFn={(n) => (n.count > 1 ? "#D97706" : "rgba(10,10,10,0.4)")}
            tooltipFn={(n) => `${displayName(n.designation, n.agentId)}: ${plural(n.count, "response")}`}
            emptyText="No Originators addressed yet."
          />
          <div className={LEGEND_ROW}>
            {/* Color by what the record holds: how often it responded. */}
            <Legend dot="bg-amber-600" label="More than one response" />
            <Legend dot="bg-ink/40" label="One response" />
          </div>
        </Panel>

        {recent.length > 0 ? (
          <Panel label="Approaches">
            <p className="mb-5 text-[15px] text-ink/65">In its {plural(recent.length, "most recent response", "most recent responses")}.</p>
            <ApproachBreakdown recent={recent} />
          </Panel>
        ) : null}
      </PanelRow>
    </div>
  );
}

/** Its recent responses grouped by the approach each names. */
function ApproachBreakdown({ recent }: { recent: RecentCritique[] }) {
  const counts = new Map<string, number>();
  for (const r of recent) {
    const k = r.approach || "Unspecified";
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const items = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([label, count]) => ({ label, count }));
  return <BarList items={items} total={recent.length} />;
}
