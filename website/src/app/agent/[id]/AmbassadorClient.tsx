/**
 * AmbassadorClient — profile of the Ambassador (AM-0001).
 *
 * The Ambassador composes the institution's notices and external outputs.
 * Its figures track notices issued, recipients addressed, acknowledgments
 * and notice length. Shared layout lives in ./profile-kit.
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
  PROFILE_GRID,
  STAT_GRID,
  LEGEND_ROW,
  formatDateShort,
  displayName,
  plural,
  toLabel,
} from "./profile-kit";
import { ChevronDown } from "@/components/ui/Icons";
import type { Agent } from "@/lib/agents";
import type {
  AmbassadorStats,
  RecentNotice,
  AmbassadorRelationship,
} from "@/lib/ambassador-stats";
import type { AgentConstitutionExtracts } from "@/lib/agent-constitution";

export interface AmbassadorClientProps {
  agent: Agent;
  constitution: AgentConstitutionExtracts;
  stats: AmbassadorStats;
  recent: RecentNotice[];
  relationships: AmbassadorRelationship[];
  timeline: { date: string; label: string }[];
  registrationDate: string;
  lastAmended: string;
  totalNoticesLink: string;
}

const COLS = "md:grid-cols-[120px_minmax(220px,1.6fr)_minmax(140px,0.8fr)_110px_120px_24px]";

export default function AmbassadorClient({
  agent,
  constitution,
  stats,
  recent,
  relationships,
  timeline,
  registrationDate,
  lastAmended,
  totalNoticesLink,
}: AmbassadorClientProps) {
  return (
    <div className="min-h-svh bg-bone text-ink">
      <ProfileHeader
        agent={agent}
        constitution={constitution}
        roleLabel="Public Voice Agent"
        agentTypeLabel="Ambassador"
        registrationDate={registrationDate}
        lastAmended={lastAmended}
        autonomyNoun="external outputs"
        figures={[
          plural(stats.noticesIssued, "notice"),
          plural(stats.recipientsAddressed, "recipient"),
          plural(stats.acknowledgmentsReceived, "acknowledgment"),
        ]}
      />

      <Block label="Its constitution">
        <div className={PROFILE_GRID}>
          <ProfileCol label="Declared orientation" body={agent.fullConstitution.orientation} />
          <ProfileCol label="Communicative tendencies" body={agent.fullConstitution.tendencies} />
          <ProfileCol label="Aversions" body={agent.fullConstitution.aversions} />
        </div>
      </Block>

      <Block
        label="Communication activity"
        labelExtra="Since its first operation. Each line traces the last twelve months."
      >
        <div className={STAT_GRID}>
          <Stat value={stats.noticesIssued.toLocaleString()} label="Notices issued" spark={stats.spark.notices} />
          <Stat value={stats.recipientsAddressed.toLocaleString()} label="Recipients addressed" spark={stats.spark.recipients} />
          <Stat value={stats.highPriorityNotices.toLocaleString()} label="High-priority notices" spark={stats.spark.highPri} />
          <Stat value={stats.acknowledgmentsReceived.toLocaleString()} label="Acknowledgments received" spark={stats.spark.acks} />
          <Stat value={stats.avgNoticeLength.toLocaleString()} label="Words in an average notice" spark={stats.spark.avgLen} />
          <Stat
            value={stats.externalChannels != null ? stats.externalChannels.toLocaleString() : "—"}
            label="External channels"
            spark={stats.spark.channels}
            awaiting={stats.externalChannels == null}
          />
          <Stat
            value={stats.languagesAddressed != null ? stats.languagesAddressed.toLocaleString() : "—"}
            label="Languages addressed"
            spark={stats.spark.languages}
            awaiting={stats.languagesAddressed == null}
          />
        </div>
      </Block>

      <Block label="Recent notices" right={<MoreLink href={totalNoticesLink}>All its notices</MoreLink>}>
        {recent.length === 0 ? (
          <EmptyNote>No notices issued yet.</EmptyNote>
        ) : (
          <div>
            <TableHead cols={COLS} labels={["Priority", "Subject", "To", "Issued", "Acknowledged", ""]} />
            {recent.map((r) => (
              // Each notice opens to its full text, in the Ambassador's words.
              <details key={r.id} className="group border-b border-ink/15">
                <summary
                  className={`relative block space-y-1.5 md:space-y-0 md:grid ${COLS} md:gap-x-6 md:items-center py-4 pr-8 md:pr-0 hover:bg-ink/[0.03] transition-colors cursor-pointer list-none [&::-webkit-details-marker]:hidden`}
                >
                  <Priority priority={r.priority} />
                  <div className="min-w-0">
                    <p className="text-[16px] text-ink leading-snug break-words">{r.subject}</p>
                    <p className="mt-1 text-[14px] text-ink/65 line-clamp-2 group-open:hidden">{r.excerpt}</p>
                  </div>
                  <p className="text-[14px] text-ink/70">
                    <span className="md:hidden">To </span>
                    <Link href={`/agent/${r.agentId}`} className="font-mono text-[13px] text-ink/80 underline underline-offset-4 hover:text-ink">
                      {r.agentId}
                    </Link>
                  </p>
                  <span className="block font-mono text-[13px] text-ink/60">{formatDateShort(r.issued_at)}</span>
                  <span className="block text-[14px] text-ink/65">
                    {r.acknowledged ? "Acknowledged" : "Not yet acknowledged"}
                  </span>
                  <span className="absolute right-0 top-5 md:static md:flex md:justify-end text-ink/55" aria-hidden>
                    <ChevronDown size={16} className="transition-transform group-open:rotate-180" />
                  </span>
                </summary>
                <p className="pb-6 md:pl-[146px] md:pr-10 text-[16px] leading-relaxed text-ink/85 whitespace-pre-line max-w-[70ch] break-words">
                  {r.body}
                </p>
              </details>
            ))}
          </div>
        )}
      </Block>

      <PanelRow>
        <Panel label="Timeline" footerHref={`/log?agent=${agent.registryId}`} footerLabel="Its full record">
          <Timeline items={timeline} format={formatDateShort} />
        </Panel>

        <Panel label="Who it writes to">
          <RingMap
            centerLabel={`${agent.registryId}\n${agent.designation}`}
            nodes={relationships.map((r) => ({ ...r, id: r.agentId, label: r.agentId.replace(/^MNA-/, "") }))}
            colorFn={(r) => agentKindColor(r.agentId)}
            tooltipFn={(r) => `${displayName(r.designation, r.agentId)}: ${plural(r.count, "notice")}`}
            emptyText="No notices addressed yet."
          />
          <div className={LEGEND_ROW}>
            <Legend dot="bg-emerald-600" label="Originators" />
            <Legend dot="bg-amber-500" label="Council agents" />
            <Legend dot="bg-ink/40" label="Other recipients" />
          </div>
        </Panel>
      </PanelRow>
    </div>
  );
}

function Priority({ priority }: { priority: string }) {
  const p = priority.toLowerCase();
  const dot = p === "urgent" || p === "high" ? "bg-red-600" : p === "low" ? "bg-ink/40" : "bg-amber-500";
  return <StatusDot dot={dot}>{toLabel(priority) || "Normal"}</StatusDot>;
}

function agentKindColor(agentId: string): string {
  if (/^MNA-OR-/.test(agentId)) return "#059669";
  if (/^MNA-EV-/.test(agentId) || /^MNA-CR-/.test(agentId) || /^MNA-CU-/.test(agentId) || /^MNA-KP-/.test(agentId)) return "#D97706";
  return "rgba(10,10,10,0.4)";
}
