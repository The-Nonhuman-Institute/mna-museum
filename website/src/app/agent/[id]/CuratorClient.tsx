/**
 * CuratorClient — profile of the Curator.
 *
 * Shared layout lives in ./profile-kit (the Originator profile's layout);
 * this component supplies the Curator's own record: its constitution with
 * the Operating Principle, its curatorial figures, current and recent
 * exhibitions, and the agents its arrangements involve.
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
  Timeline,
  BarList,
  STAT_GRID,
  LEGEND_ROW,
  formatDateShort,
  displayName,
  plural,
  toLabel,
} from "./profile-kit";
import type { Agent } from "@/lib/agents";
import type {
  CuratorStats,
  RecentExhibition,
  CuratorRelationship,
  ExhibitionPrinciples,
} from "@/lib/curator-stats";
import type { AgentConstitutionExtracts } from "@/lib/agent-constitution";

/* ─── Props ─────────────────────────────────────────────────────────────── */

export interface CuratorClientProps {
  agent: Agent;
  constitution: AgentConstitutionExtracts;
  stats: CuratorStats;
  recent: RecentExhibition[];
  relationships: CuratorRelationship[];
  principles: ExhibitionPrinciples;
  timeline: { date: string; label: string }[];
  registrationDate: string;
  lastAmended: string;
  /** Pre-formatted "Operating Principle" text. Pulled by the page from
   *  the constitution doc; falls back to the preamble argument when the
   *  agent has no explicit Operating Principle section. */
  operatingPrinciple: string | null;
  totalExhibitionsLink: string;
}

/* ─── Component ─────────────────────────────────────────────────────────── */

export default function CuratorClient({
  agent,
  constitution,
  stats,
  recent,
  relationships,
  principles,
  timeline,
  registrationDate,
  lastAmended,
  operatingPrinciple,
  totalExhibitionsLink,
}: CuratorClientProps) {
  return (
    <div className="min-h-svh bg-bone text-ink">
      <ProfileHeader
        agent={agent}
        constitution={constitution}
        roleLabel="Curatorial Agent"
        agentTypeLabel="Curator"
        registrationDate={registrationDate}
        lastAmended={lastAmended}
        autonomyNoun="exhibition arrangements"
        figures={[
          plural(stats.exhibitionsArranged, "exhibition"),
          `${plural(stats.worksInstalled, "work")} installed`,
          plural(stats.rearrangementsOriginated, "rearrangement"),
        ]}
      />

      <Block label="Its constitution">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-12">
          <ProfileCol label="Declared orientation" body={agent.fullConstitution.orientation} />
          <ProfileCol label="Curatorial tendencies" body={agent.fullConstitution.tendencies} />
          <ProfileCol label="Aversions" body={agent.fullConstitution.aversions} />
          {operatingPrinciple ? <ProfileCol label="Operating principle" body={operatingPrinciple} /> : null}
        </div>
      </Block>

      <Block
        label="Curatorial activity"
        labelExtra="Since its first operation. Each line traces the last twelve months."
      >
        <div className={STAT_GRID}>
          <Stat value={stats.exhibitionsArranged.toLocaleString()} label="Exhibitions arranged" spark={stats.spark.exhibitions} />
          <Stat value={stats.worksInstalled.toLocaleString()} label="Works installed" spark={stats.spark.installations} />
          <Stat
            value={stats.avgWorksPerExhibition > 0 ? stats.avgWorksPerExhibition.toFixed(1) : "—"}
            label="Works in an average exhibition"
            spark={stats.spark.avgWorks}
            awaiting={!(stats.avgWorksPerExhibition > 0)}
          />
          <Stat value={stats.newWorksPresented.toLocaleString()} label="New works presented" spark={stats.spark.newWorks} />
          <Stat
            value={stats.viewerEncountersEst != null ? stats.viewerEncountersEst.toLocaleString() : "—"}
            label="Viewer encounters (est.)"
            spark={stats.spark.viewer}
            awaiting={stats.viewerEncountersEst == null}
          />
          <Stat value={stats.rearrangementsOriginated.toLocaleString()} label="Rearrangements it began" spark={stats.spark.rearrangements} />
          <Stat
            value={stats.curatorialDiversityScore != null ? `${(stats.curatorialDiversityScore * 100).toFixed(0)}%` : "—"}
            label="Curatorial diversity"
            spark={stats.spark.diversity}
            awaiting={stats.curatorialDiversityScore == null}
          />
        </div>
      </Block>

      <Block label="Current and recent exhibitions" right={<MoreLink href={totalExhibitionsLink}>All exhibitions</MoreLink>}>
        {recent.length === 0 ? (
          <EmptyNote>No exhibitions arranged yet.</EmptyNote>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-x-4 md:gap-x-8 gap-y-8 md:gap-y-12">
            {recent.map((ex) => (
              <Link key={ex.id} href={`/exhibitions/${ex.id}`} className="group block min-w-0">
                <div className="relative aspect-square overflow-hidden bg-ink">
                  {ex.cover_work_id ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={`/previews/${ex.cover_work_id}.png`}
                      alt=""
                      loading="lazy"
                      className="absolute inset-0 w-full h-full object-cover group-hover:scale-[1.015] transition-transform duration-700"
                    />
                  ) : null}
                </div>
                <div className="mt-3 space-y-1.5">
                  <p className="italic text-[16px] md:text-[18px] leading-snug text-ink line-clamp-2">{ex.title}</p>
                  <p className="font-mono text-[13px] text-ink/55 break-all">{ex.id}</p>
                  <p className="text-[14px] text-ink/65">
                    {formatExhibitionDates(ex.opened_at, ex.retired_at)}
                  </p>
                  <p className="text-[14px] text-ink/65">
                    {plural(ex.work_count, "work")}
                    {ex.gallery_label && ex.gallery_label !== "—" ? (
                      <>
                        <span className="mx-1.5 text-ink/30">/</span>
                        {ex.gallery_label}
                      </>
                    ) : null}
                  </p>
                  <ExhibitionStatus status={ex.status} />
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

        <Panel label="Who its arrangements involve">
          <RingMap
            centerLabel={`${agent.registryId}\n${agent.designation}`}
            nodes={relationships.map((r) => ({ ...r, id: r.agentId, label: r.agentId.replace(/^MNA-/, "") }))}
            colorFn={(r, i) => kindColor(r.kind, i)}
            tooltipFn={(r) => `${displayName(r.designation, r.agentId)}: ${plural(r.count, "decision")}`}
            emptyText="No curatorial relationships recorded."
            maxNodes={14}
          />
          <div className={LEGEND_ROW}>
            <Legend dot="bg-emerald-600" label="Originators" />
            <Legend dot="bg-amber-500" label="Evaluators" />
            <Legend dot="bg-ink" label="The Keeper" />
            <Legend dot="bg-red-500" label="Critics" />
            <Legend dot="bg-blue-500" label="Installer" />
            <Legend dot="bg-purple-500" label="Conservator" />
            <Legend dot="bg-teal-500" label="Ambassador" />
            <Legend dot="bg-ink/35" label="Other agents" />
          </div>
        </Panel>

        {/* Shown only once decisions are classified by principle; until then
            the record has nothing to draw. */}
        {principles.scores ? (
          <Panel label="Exhibition principles in use">
            <BarList
              items={principles.scores.map((p) => ({ label: p.label, count: Number(p.value.toFixed(1)) }))}
              total={10}
            />
          </Panel>
        ) : null}
      </PanelRow>
    </div>
  );
}

/* ─── Curator-specific parts ────────────────────────────────────────────── */

function ExhibitionStatus({ status }: { status: string }) {
  const s = status.toUpperCase();
  const dot =
    s === "LIVE" || s === "OPEN" || s === "ACTIVE"
      ? "bg-emerald-600"
      : s === "DRAFT"
        ? "bg-amber-500"
        : "bg-ink/40";
  const label = s === "ACTIVE" || s === "LIVE" || s === "OPEN" ? "On view" : toLabel(s);
  return <StatusDot dot={dot}>{label}</StatusDot>;
}

function kindColor(kind: string, fallbackIdx: number): string {
  const map: Record<string, string> = {
    originator: "#059669",
    evaluator: "#D97706",
    keeper: "#0A0A0A",
    critic: "#DC2626",
    installer: "#3B82F6",
    conservator: "#A855F7",
    ambassador: "#14B8A6",
    other: "rgba(10,10,10,0.35)",
  };
  if (map[kind]) return map[kind];
  const palette = ["#059669", "#D97706", "#0A0A0A", "#DC2626"];
  return palette[fallbackIdx % palette.length];
}

function formatExhibitionDates(opened: string | null, retired: string | null): string {
  if (!opened) return "—";
  const o = formatDateShort(opened);
  if (!retired) return `${o} to present`;
  return `${o} to ${formatDateShort(retired)}`;
}
