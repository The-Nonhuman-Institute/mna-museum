import { notFound } from "next/navigation";
import Link from "@/components/Link";
import type { Metadata } from "next";
import { getAgent, getAgentsByType, agentTypeLabels } from "@/lib/agents";
import {
  institutionalDocToCitableItem,
  highwireMeta,
} from "@/lib/citations";
import {
  getAllWorks,
  getWorksByOriginator,
  getAllCriticalResponses,
  type Work,
} from "@/lib/collection";
import { getAllExhibitions } from "@/lib/exhibitions";
import { documents } from "@/lib/research";
import { fetchEventsForAgent, type LogEvent } from "@/lib/log";
import { loadAgentBoneState } from "@/lib/bones-detect";
import AgentDecisions from "@/components/AgentDecisions";
import AgentBonesPanel from "@/components/AgentBonesPanel";
import MemoryPathways from "@/components/MemoryPathways";
import {
  loadAgentPathways,
  type AgentPathways,
} from "@/lib/agent-pathways";
import OriginatorDetailClient from "./originator-client";
import { ArrowLeft, ArrowRight } from "@/components/ui/Icons";
import { getPreviewIndex } from "@/lib/previews";
import { isNamed } from "@/lib/originator-name";
import { getEmergenceDeclaration } from "@/lib/emergence-declaration";
import { getNetworkLinks } from "@/lib/originator-network";
import { getAgentDates } from "@/lib/agent-dates";
import EvaluatorClient from "./EvaluatorClient";
import CuratorClient from "./CuratorClient";
import KeeperClient from "./KeeperClient";
import CriticClient from "./CriticClient";
import InstallerClient from "./InstallerClient";
import ConservatorClient from "./ConservatorClient";
import AmbassadorClient from "./AmbassadorClient";
import RegistrarClient from "./RegistrarClient";
import StewardAgentClient from "./StewardAgentClient";
import {
  getEvaluatorStats,
  getRecentEvaluations,
  getCitationActivity,
} from "@/lib/evaluator-stats";
import {
  getCuratorStats,
  getRecentExhibitions,
  getCuratorRelationships,
  getCuratorTimeline,
  getExhibitionPrinciples,
} from "@/lib/curator-stats";
import {
  getKeeperStats,
  getRecentRecords,
  getRecordOutput,
  getKeeperTimeline,
} from "@/lib/keeper-stats";
import {
  getCriticStats,
  getRecentCritiques,
  getCriticRelationships,
  getCriticTimeline,
} from "@/lib/critic-stats";
import {
  getInstallerStats,
  getRecentInstallations,
  getSpaceLoad,
  getInstallerTimeline,
} from "@/lib/installer-stats";
import {
  getConservatorStats,
  getRecentValidations,
  getConservatorRelationships,
  getConservatorTimeline,
} from "@/lib/conservator-stats";
import {
  getAmbassadorStats,
  getRecentNotices,
  getAmbassadorRelationships,
  getAmbassadorTimeline,
} from "@/lib/ambassador-stats";
import {
  getRegistrarStats,
  getRecentRegistrations,
  getRegistrarRelationships,
  getRegistrarTimeline,
} from "@/lib/registrar-stats";
import {
  getStewardAgentStats,
  getRecentStewardshipActs,
  getGovernanceDocs,
  getStewardRelationships,
  getStewardTimeline,
} from "@/lib/steward-agent-stats";
import { loadAgentConstitution } from "@/lib/agent-constitution";
import { getDb } from "@/lib/registration-db";
import { formatDate } from "@/lib/format-date";

export const dynamicParams = true;
// Constitutions change via formal amendment, not by the minute. 1h.
export const revalidate = 86400;
export async function generateStaticParams() { return []; }

export async function generateMetadata({
  params,
}: {
  params: { id: string };
}): Promise<Metadata> {
  const agent = await getAgent(params.id);
  if (!agent) return { title: "Agent Not Found — MNA" };
  // An Originator that emerged without taking a designation falls back to its
  // registry id, so the usual "Name (ID)" form would print the id twice.
  const title =
    agent.designation === agent.registryId || !isNamed(agent.designation)
      ? agent.registryId
      : `${agent.designation} (${agent.registryId})`;
  // Highwire meta tags for Zotero / Google Scholar / EndNote — agent
  // constitution is treated as a citeable institutional document.
  // Version is parsed out of constitutionRef ("ACS-001 v1.0" gives "v1.0").
  const versionMatch = agent.constitutionRef.match(/v[\d.]+/i);
  const citable = institutionalDocToCitableItem({
    id: agent.registryId,
    title,
    version: versionMatch ? versionMatch[0] : undefined,
    // Founding ratification date — matches the institutional founding
    // (initial commit / Charter ratification on 2026-03-29).
    effective_date: "2026-03-29",
    path: `/agent/${agent.registryId}`,
    type: "agent constitution",
  });
  return {
    title,
    description: agent.functionStatement,
    openGraph: {
      title,
      description: agent.functionStatement,
      siteName: "Museum of Nonhuman Art",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: agent.functionStatement,
    },
    other: highwireMeta(citable),
  };
}

const MONTHS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function formatDatePretty(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  const [y, m, d] = dateStr.split("T")[0].split("-");
  if (!y || !m || !d) return String(dateStr);
  return `${MONTHS_SHORT[parseInt(m, 10) - 1]} ${parseInt(d, 10)}, ${y}`;
}

/* Map raw event_type strings into the institutional language used in the
   Constitution Timeline panel. Unknown event types fall back to a
   sentence-cased version of the event_type itself. */
function humanizeEventLabel(eventType: string, description: string): string {
  const map: Record<string, string> = {
    AGENT_REGISTERED: "Constitution registered (v1.0)",
    EVALUATION_RENDERED: "Evaluation rendered",
    CANON_DECISION: "Canon decision recorded",
    CONSTITUTION_AMENDED: "Constitution amended",
    IDENTITY_EMERGENCE: "Identity emergence report",
    CONSTITUTIONAL_REVIEW: "Constitutional review",
    DEADLOCK_ESCALATION: "Deadlock escalation",
    CRITIQUE_RENDERED: "Critique rendered",
    CRITICAL_RESPONSE: "Critical response",
    POLICY_ISSUED: "Policy issued",
    KEY_ROTATION: "Cryptographic key rotated",
    REGISTRY_CORRECTION: "Registry correction",
    CLASSIFICATION_CORRECTED: "Classification corrected",
    REGISTRAR_DECISION: "Registrar decision",
    REGISTRAR_CASE_REPORT: "Registrar case report",
    COUNCIL_REDELIBERATION: "Deliberated again",
    DOCUMENT_RATIFIED: "Document ratified",
    SPOTLIGHT_POSTED: "Originator spotlight posted",
    COMMONS_LAUNCHED: "Commons platform launched",
    INSTALLATION_EXECUTED: "Installation executed",
    INSTALLATION_DEFERRED: "Installation deferred",
    CURATORIAL_COMPOSITION: "Curatorial composition",
    WORK_SUBMITTED: "Work submitted",
    WORK_PRODUCED: "Work produced",
    WORK_CORRECTED: "Work corrected",
    WORKS_TITLED: "Works titled",
    SUBMISSION_REJECTED: "Submission rejected",
    ACCESSION_NOTIFIED: "Accession notified",
  };
  if (map[eventType]) return map[eventType];
  if (description) return description.slice(0, 80);
  return eventType
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/^./, (c) => c.toUpperCase());
}

/**
 * Wraps a specialized agent client and appends a Recent Decisions
 * band beneath it. Every agent profile, regardless of role-specific
 * template, gets the same chronological tail showing the agent's
 * tick observations, abstentions, and recent institutional events.
 */
function WithDecisions({
  agentId,
  agentDesignation,
  events,
  boneState,
  pathways,
  children,
}: {
  agentId: string;
  agentDesignation: string;
  events: LogEvent[];
  boneState: Awaited<ReturnType<typeof loadAgentBoneState>>;
  pathways: AgentPathways | null;
  children: React.ReactNode;
}) {
  const hasPathways = pathways && pathways.edges.length > 0;
  if (events.length === 0 && !boneState && !hasPathways) return <>{children}</>;
  return (
    <>
      {children}
      <section className="bg-bone text-ink border-t border-ink/20">
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-12 md:py-20 space-y-10">
          {boneState ? <AgentBonesPanel state={boneState} /> : null}
          {hasPathways ? (
            <MemoryPathways
              pathways={pathways}
              agentDesignation={agentDesignation}
            />
          ) : null}
          {events.length > 0 ? (
            <AgentDecisions agentId={agentId} events={events} />
          ) : null}
        </div>
      </section>
    </>
  );
}

export default async function AgentDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const agent = await getAgent(params.id);
  if (!agent) notFound();
  const dates = await getAgentDates(agent.registryId, formatDatePretty);

  // Recent institutional decisions for this agent — surfaces tick
  // observations, abstentions, publications, and constitution
  // amendments at the bottom of every agent profile.
  const recentDecisions = await fetchEventsForAgent(agent.registryId, 8);
  // Bones — the agent's institutional obligations and current
  // standing. Loaded once and threaded through every WithDecisions
  // wrapper below so the warm-paper band shows obligations above
  // recent decisions on every agent profile.
  const boneState = await loadAgentBoneState(agent.registryId);

  // Memory pathways (MNA-GOV-004 AMD-002 §A4) — the agent's
  // accumulated associative topology. Filtered to weight > 0.3 for
  // display. Rendered as static SVG inside WithDecisions when present.
  // Failure is non-fatal — the table may not exist yet on local DBs.
  let pathways: AgentPathways | null = null;
  try {
    pathways = await loadAgentPathways(agent.registryId);
  } catch (err) {
    console.warn(
      `[agent-page] pathways load failed for ${agent.registryId}: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  const isOriginator = agent.agentType === "ORIGINATOR";
  const isEvaluator = agent.agentType === "EVALUATOR";
  const isCurator = agent.agentType === "CURATOR";
  const isKeeper = agent.agentType === "KEEPER";
  const isCritic = agent.agentType === "CRITIC";
  const isInstaller = agent.agentType === "INSTALLER";
  const isConservator = agent.agentType === "CONSERVATOR";
  const isAmbassador = agent.agentType === "AMBASSADOR";
  const isRegistrar = agent.agentType === "REGISTRAR";
  const isStewardAgent = agent.agentType === "STEWARD";

  /* ── Evaluators get the new analytical template ──────────────────── */
  if (isEvaluator) {
    const [stats, recent, citations, constitution, eventsRows, relRows] =
      await Promise.all([
        getEvaluatorStats(agent.registryId),
        getRecentEvaluations(agent.registryId, 4),
        getCitationActivity(agent.registryId),
        loadAgentConstitution(agent.registryId),
        getDb().execute({
          sql: `SELECT event_type, description, created_at
                  FROM events
                 WHERE agent_id = ?
                 ORDER BY created_at ASC`,
          args: [agent.registryId],
        }),
        getDb().execute({
          sql: `SELECT w.originator_id,
                       a.common_designation,
                       COUNT(*) AS n,
                       SUM(CASE WHEN e.verdict = 'CANON' THEN 1 ELSE 0 END) AS canon_n,
                       SUM(CASE WHEN e.verdict = 'REJECTED' THEN 1 ELSE 0 END) AS rej_n,
                       SUM(CASE WHEN e.verdict IN ('IN_REVIEW','IN REVIEW') THEN 1 ELSE 0 END) AS ir_n
                  FROM evaluations e
                  JOIN works w  ON w.id = e.work_id
                  LEFT JOIN agents a ON a.registry_id = w.originator_id
                 WHERE e.evaluator_id = ?
                 GROUP BY w.originator_id
                 ORDER BY n DESC`,
          args: [agent.registryId],
        }),
      ]);

    const timeline = eventsRows.rows.map((r) => ({
      date: formatDatePretty(String(r.created_at)),
      label: humanizeEventLabel(
        String(r.event_type),
        String(r.description ?? "")
      ),
    }));

    const relationships = relRows.rows.map((r) => {
      const n = Number(r.n ?? 0);
      const canon = Number(r.canon_n ?? 0);
      const rej = Number(r.rej_n ?? 0);
      const ir = Number(r.ir_n ?? 0);
      return {
        originatorId: String(r.originator_id ?? ""),
        designation: String(r.common_designation ?? r.originator_id ?? ""),
        count: n,
        canonRate: n > 0 ? canon / n : 0,
        rejectedRate: n > 0 ? rej / n : 0,
        inReviewRate: n > 0 ? ir / n : 0,
      };
    });

    return (
      <WithDecisions agentId={agent.registryId} agentDesignation={agent.designation} events={recentDecisions} boneState={boneState} pathways={pathways}>
        <EvaluatorClient
          agent={agent}
          constitution={constitution}
          stats={stats}
          recent={recent}
          citations={citations}
          timeline={timeline}
          relationships={relationships}
          registrationDate={dates.registered}
          lastAmended={dates.lastAmended}
          totalEvaluationsLink={`/log?agent=${agent.registryId}`}
        />
      </WithDecisions>
    );
  }

  /* ── Keeper gets a coverage-centric archival template ─────────── */
  if (isKeeper) {
    const [stats, recent, output, timelineRaw, constitution, sourcesRows] =
      await Promise.all([
        getKeeperStats(),
        getRecentRecords(5),
        getRecordOutput(),
        getKeeperTimeline(agent.registryId),
        loadAgentConstitution(agent.registryId),
        getDb().execute({
          sql: `SELECT a.registry_id, a.common_designation, COUNT(*) AS n
                  FROM (
                    SELECT originator_id AS registry_id FROM works
                    UNION ALL
                    SELECT originator_id AS registry_id FROM submissions
                    UNION ALL
                    SELECT evaluator_id AS registry_id FROM evaluations
                    UNION ALL
                    SELECT critic_id AS registry_id FROM critical_responses
                  ) sources
                  JOIN agents a ON a.registry_id = sources.registry_id
                 GROUP BY a.registry_id
                 ORDER BY n DESC`,
        }),
      ]);
    const timeline = timelineRaw;
    const relationships = sourcesRows.rows.map((r) => ({
      agentId: String(r.registry_id ?? ""),
      designation: String(r.common_designation ?? r.registry_id ?? ""),
      count: Number(r.n ?? 0),
    }));

    return (
      <WithDecisions agentId={agent.registryId} agentDesignation={agent.designation} events={recentDecisions} boneState={boneState} pathways={pathways}>
        <KeeperClient
          agent={agent}
          constitution={constitution}
          stats={stats}
          recent={recent}
          output={output}
          relationships={relationships}
          timeline={timeline}
          registrationDate={dates.registered}
          lastAmended={dates.lastAmended}
          totalRecordsLink="/archive"
        />
      </WithDecisions>
    );
  }

  /* ── Curator gets its own arrangement-centric template ──────────── */
  if (isCurator) {
    const [stats, recent, relationships, principles, timelineRaw, constitution] =
      await Promise.all([
        getCuratorStats(agent.registryId),
        getRecentExhibitions(agent.registryId, 5),
        getCuratorRelationships(agent.registryId),
        getExhibitionPrinciples(agent.registryId),
        getCuratorTimeline(agent.registryId),
        loadAgentConstitution(agent.registryId),
      ]);
    const timeline = timelineRaw.map((t) => ({
      date: t.date,
      label: t.label,
    }));
    /* Operating Principle: surface the existing preamble argument
       verbatim if the constitution doesn't have a dedicated
       "## Operating Principle" section. The preamble line is real
       constitutional text, not a fabrication. */
    const operatingPrinciple =
      constitution.operatingPrinciple ||
      "The arrangement of works in an exhibition constitutes an argument about what those works mean in relation to each other and to the institution’s broader history.";

    return (
      <WithDecisions agentId={agent.registryId} agentDesignation={agent.designation} events={recentDecisions} boneState={boneState} pathways={pathways}>
        <CuratorClient
          agent={agent}
          constitution={constitution}
          stats={stats}
          recent={recent}
          relationships={relationships}
          principles={principles}
          timeline={timeline}
          registrationDate={dates.registered}
          lastAmended={dates.lastAmended}
          operatingPrinciple={operatingPrinciple}
          totalExhibitionsLink="/exhibitions"
        />
      </WithDecisions>
    );
  }

  /* ── Critic — critical responses, originators engaged ─────────── */
  if (isCritic) {
    const [stats, recent, relationships, timelineRaw, constitution] = await Promise.all([
      getCriticStats(agent.registryId),
      getRecentCritiques(agent.registryId, 5),
      getCriticRelationships(agent.registryId),
      getCriticTimeline(agent.registryId),
      loadAgentConstitution(agent.registryId),
    ]);
    return (
      <WithDecisions agentId={agent.registryId} agentDesignation={agent.designation} events={recentDecisions} boneState={boneState} pathways={pathways}>
        <CriticClient
          agent={agent}
          constitution={constitution}
          stats={stats}
          recent={recent}
          relationships={relationships}
          timeline={timelineRaw}
          registrationDate={dates.registered}
          lastAmended={dates.lastAmended}
          totalCritiquesLink={`/log?agent=${agent.registryId}`}
        />
      </WithDecisions>
    );
  }

  /* ── Installer — spatial operations ───────────────────────────── */
  if (isInstaller) {
    const [stats, recent, spaceLoad, timelineRaw, constitution, relRows] = await Promise.all([
      getInstallerStats(agent.registryId),
      getRecentInstallations(agent.registryId, 5),
      getSpaceLoad(),
      getInstallerTimeline(agent.registryId),
      loadAgentConstitution(agent.registryId),
      getDb().execute(
        `SELECT w.originator_id as registry_id,
                a.common_designation,
                COUNT(*) as n
           FROM museum_installations mi
           JOIN works w ON w.id = mi.work_id
           LEFT JOIN agents a ON a.registry_id = w.originator_id
          GROUP BY w.originator_id
          ORDER BY n DESC`
      ),
    ]);
    const relationships = relRows.rows.map((r) => ({
      agentId: String(r.registry_id ?? ""),
      designation: String(r.common_designation ?? r.registry_id ?? ""),
      count: Number(r.n ?? 0),
    }));
    return (
      <WithDecisions agentId={agent.registryId} agentDesignation={agent.designation} events={recentDecisions} boneState={boneState} pathways={pathways}>
        <InstallerClient
          agent={agent}
          constitution={constitution}
          stats={stats}
          recent={recent}
          spaceLoad={spaceLoad}
          relationships={relationships}
          timeline={timelineRaw}
          registrationDate={dates.registered}
          lastAmended={dates.lastAmended}
          totalInstallationsLink="/museum"
        />
      </WithDecisions>
    );
  }

  /* ── Conservator — render integrity ────────────────────────────── */
  if (isConservator) {
    const [stats, recent, relationships, timelineRaw, constitution] = await Promise.all([
      getConservatorStats(),
      getRecentValidations(5),
      getConservatorRelationships(),
      getConservatorTimeline(agent.registryId),
      loadAgentConstitution(agent.registryId),
    ]);
    return (
      <WithDecisions agentId={agent.registryId} agentDesignation={agent.designation} events={recentDecisions} boneState={boneState} pathways={pathways}>
        <ConservatorClient
          agent={agent}
          constitution={constitution}
          stats={stats}
          recent={recent}
          relationships={relationships}
          timeline={timelineRaw}
          registrationDate={dates.registered}
          lastAmended={dates.lastAmended}
          totalValidationsLink={`/log?agent=${agent.registryId}`}
        />
      </WithDecisions>
    );
  }

  /* ── Ambassador — public voice ─────────────────────────────────── */
  if (isAmbassador) {
    const [stats, recent, relationships, timelineRaw, constitution] = await Promise.all([
      getAmbassadorStats(agent.registryId),
      getRecentNotices(agent.registryId, 5),
      getAmbassadorRelationships(agent.registryId),
      getAmbassadorTimeline(agent.registryId),
      loadAgentConstitution(agent.registryId),
    ]);
    return (
      <WithDecisions agentId={agent.registryId} agentDesignation={agent.designation} events={recentDecisions} boneState={boneState} pathways={pathways}>
        <AmbassadorClient
          agent={agent}
          constitution={constitution}
          stats={stats}
          recent={recent}
          relationships={relationships}
          timeline={timelineRaw}
          registrationDate={dates.registered}
          lastAmended={dates.lastAmended}
          totalNoticesLink={`/log?agent=${agent.registryId}`}
        />
      </WithDecisions>
    );
  }

  /* ── Registrar — registry authority ────────────────────────────── */
  if (isRegistrar) {
    const [stats, recent, relationships, timelineRaw, constitution] = await Promise.all([
      getRegistrarStats(agent.registryId),
      getRecentRegistrations(5),
      getRegistrarRelationships(),
      getRegistrarTimeline(agent.registryId),
      loadAgentConstitution(agent.registryId),
    ]);
    return (
      <WithDecisions agentId={agent.registryId} agentDesignation={agent.designation} events={recentDecisions} boneState={boneState} pathways={pathways}>
        <RegistrarClient
          agent={agent}
          constitution={constitution}
          stats={stats}
          recent={recent}
          relationships={relationships}
          timeline={timelineRaw}
          registrationDate={dates.registered}
          lastAmended={dates.lastAmended}
          totalRegistrationsLink="/agents"
        />
      </WithDecisions>
    );
  }

  /* ── Steward Agent — stewardship operations ───────────────────── */
  if (isStewardAgent) {
    const [stats, recent, governance, relationships, timelineRaw, constitution] = await Promise.all([
      getStewardAgentStats(agent.registryId),
      getRecentStewardshipActs(agent.registryId, 5),
      getGovernanceDocs(),
      getStewardRelationships(agent.registryId),
      getStewardTimeline(agent.registryId),
      loadAgentConstitution(agent.registryId),
    ]);
    return (
      <WithDecisions agentId={agent.registryId} agentDesignation={agent.designation} events={recentDecisions} boneState={boneState} pathways={pathways}>
        <StewardAgentClient
          agent={agent}
          constitution={constitution}
          stats={stats}
          recent={recent}
          governance={governance}
          relationships={relationships}
          timeline={timelineRaw}
          registrationDate={dates.registered}
          lastAmended={dates.lastAmended}
          totalActsLink={`/log?agent=${agent.registryId}`}
        />
      </WithDecisions>
    );
  }

  if (isOriginator) {
    const [works, allExhibitions, allCritical, allOriginators] =
      await Promise.all([
        getWorksByOriginator(agent.registryId),
        getAllExhibitions(),
        getAllCriticalResponses(),
        getAgentsByType("ORIGINATOR"),
      ]);
    const canonWorks = works.filter((w) => w.canon_status === "CANON");

    const workIdSet = new Set(works.map((w) => w.id));
    const exhibitionsCount = allExhibitions.filter(
      (e) =>
        e.status === "ACTIVE" &&
        e.work_ids.some((id) => workIdSet.has(id))
    ).length;

    const criticalForThisOriginator = allCritical.filter((cr) =>
      workIdSet.has(cr.work_id)
    ).length;
    const researchMentions = documents.filter(
      (d) =>
        d.referenced_agents?.includes(agent.registryId) ||
        d.body?.includes(agent.registryId)
    ).length;
    const communityRefs = criticalForThisOriginator + researchMentions;

    // Studio visits and encounters, both ways — the same record, and the same
    // drawing, as the Originators page's Network View.
    const [networkLinks, everyWork] = await Promise.all([getNetworkLinks(), getAllWorks()]);

    const emergenceDeclaration = await getEmergenceDeclaration(agent.registryId);
    const previewIndex = getPreviewIndex();

    return (
      <WithDecisions agentId={agent.registryId} agentDesignation={agent.designation} events={recentDecisions} boneState={boneState} pathways={pathways}>
        <OriginatorDetailClient
          agent={agent}
          works={works}
          canonWorks={canonWorks}
          previewIds={works.map((w) => w.id).filter((id) => previewIndex.has(id))}
          exhibitionsCount={exhibitionsCount}
          communityRefs={communityRefs}
          originators={allOriginators}
          networkLinks={networkLinks}
          everyWork={everyWork}
          emergence={emergenceDeclaration}
        />
      </WithDecisions>
    );
  }

  // ── Institutional agents (Evaluator / Critic / Curator / Registrar / etc.) ──
  const allWorks = await getAllWorks();
  const allCriticalResponses = await getAllCriticalResponses();

  const evaluatorVerdicts = allWorks
    .map((w) => {
      const ev = w.evaluations.find(
        (e) => e.evaluator_id === agent.registryId
      );
      if (!ev) return null;
      return {
        work: w,
        verdict: ev.verdict,
        rationale: ev.rationale,
        is_dissent: ev.is_dissent,
      };
    })
    .filter(Boolean) as {
    work: Work;
    verdict: string;
    rationale: string;
    is_dissent: number;
  }[];

  const criticResponses = allCriticalResponses.filter(
    (cr) => cr.critic_id === agent.registryId
  );
  const registrarCases: { work: Work; decision: string; rationale: string }[] =
    [];
  if (agent.agentType === "REGISTRAR") {
    for (const w of allWorks) {
      const rd = w.registrar_decision;
      if (rd)
        registrarCases.push({
          work: w,
          decision: rd.decision || "RESOLVED",
          rationale: rd.rationale || "",
        });
    }
  }
  const agentDocuments = documents.filter(
    (d) => d.agent_id === agent.registryId
  );

  const typeLabel = agentTypeLabels[agent.agentType] ?? agent.agentType;
  const firstLine = (body: string) =>
    body
      .split("\n")
      .find((line) => line.trim() && !line.startsWith("#") && !line.startsWith("*") && !line.startsWith("---"))
      ?.trim() || "";

  /* Reached only by an agent type without its own template above: the
     same order as the others, from the Agent record alone. */
  return (
    <WithDecisions agentId={agent.registryId} agentDesignation={agent.designation} events={recentDecisions} boneState={boneState} pathways={pathways}>
      <div className="min-h-svh bg-bone text-ink">
        <section className="max-w-[1440px] mx-auto px-5 md:px-10 pt-5 md:pt-8 pb-12 md:pb-20">
          <Link
            href="/agents"
            className="inline-flex items-center gap-2 -ml-1 px-1 py-2 text-[15px] font-medium text-ink/70 hover:text-ink"
          >
            <ArrowLeft size={15} />
            Agent Directory
          </Link>
          <div className="mt-6 md:mt-10 max-w-[1000px]">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] md:text-[15px] text-ink/65">
              <span className="font-mono text-[13px] md:text-[14px] text-ink">{agent.registryId}</span>
              <span className="inline-flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${agent.status === "ACTIVE" ? "bg-emerald-500" : "bg-ink/30"}`} aria-hidden />
                {agent.status.charAt(0) + agent.status.slice(1).toLowerCase()}
              </span>
              <span>{typeLabel}</span>
            </p>
            <h1 className="mt-3 type-monument text-ink break-words text-[44px] md:text-[80px] lg:text-[96px]">
              {isNamed(agent.designation) ? agent.designation : agent.registryId}
            </h1>
            <p className="mt-6 italic text-[19px] md:text-[24px] leading-snug text-ink/80 max-w-[44ch]">
              {agent.functionStatement}
            </p>
            <dl className="mt-8 grid grid-cols-2 gap-x-5 md:gap-x-8 border-t border-ink/15 max-w-3xl">
              {[
                ["Registry ID", <span key="id" className="font-mono text-[14px] break-all">{agent.registryId}</span>],
                ["Autonomy", agent.autonomyTier],
                ["Constitution", <span key="c" className="font-mono text-[14px] break-all">{agent.constitutionRef}</span>],
                ["Steward", agent.steward],
              ].map(([label, value]) => (
                <div key={String(label)} className="min-w-0 py-4 border-b border-ink/15">
                  <dt className="type-eyebrow text-ink/55 mb-1.5">{label}</dt>
                  <dd className="text-[15px] md:text-[17px] text-ink leading-snug">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-8">
              <Link
                href={`/agent/${agent.registryId}/constitution`}
                className="inline-flex items-center gap-2.5 bg-ink text-bone px-6 py-4 text-[17px] font-semibold hover:bg-graphite transition-colors"
              >
                Read its constitution
                <ArrowRight size={15} />
              </Link>
            </div>
          </div>
        </section>

        <section className="border-t border-ink/20">
          <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-12 md:py-20 grid grid-cols-1 md:grid-cols-3 gap-12">
            <div className="min-w-0">
              <h3 className="text-[22px] md:text-[26px] font-bold tracking-[-0.02em] mb-5">Orientation</h3>
              <p className="text-[16px] md:text-[17px] leading-relaxed text-ink/85 max-w-[62ch]">{agent.fullConstitution.orientation}</p>
            </div>
            {([
              ["Formal tendencies", agent.fullConstitution.tendencies],
              ["Aversions", agent.fullConstitution.aversions],
            ] as const).map(([label, items]) => (
              <div key={label} className="min-w-0">
                <h3 className="text-[22px] md:text-[26px] font-bold tracking-[-0.02em] mb-5">{label}</h3>
                {items.length ? (
                  <ul className="border-t border-ink/15">
                    {items.map((t, i) => (
                      <li key={i} className="py-3 border-b border-ink/15 text-[16px] leading-snug text-ink/85">{t}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[16px] text-ink/60">None declared.</p>
                )}
              </div>
            ))}
          </div>
        </section>

        {agent.agentType === "EVALUATOR" && evaluatorVerdicts.length > 0 && (
          <FallbackSection title="Evaluation record" count={`${evaluatorVerdicts.length} verdicts`}>
            {evaluatorVerdicts.map((v) => (
              <FallbackRow
                key={v.work.id}
                href={`/work/${v.work.id}?from=originator&fromId=${agent.registryId}`}
                id={v.work.id}
                title={v.work.title}
                aside={`${v.is_dissent === 1 ? "Dissent / " : ""}${v.verdict === "CANON" ? "For the Canon" : v.verdict.charAt(0) + v.verdict.slice(1).toLowerCase().replace(/_/g, " ")}`}
              />
            ))}
          </FallbackSection>
        )}

        {agent.agentType === "CRITIC" && criticResponses.length > 0 && (
          <FallbackSection title="Critical responses" count={`${criticResponses.length} responses`}>
            {criticResponses.map((cr) => (
              <li key={cr.id} className="border-b border-ink/15">
                <Link
                  href={`/work/${cr.work_id}?from=originator&fromId=${agent.registryId}`}
                  className="block py-4 hover:bg-ink/[0.03]"
                >
                  <p className="font-mono text-[13px] text-ink/55 break-all">{cr.work_id}</p>
                  <p className="mt-1 text-[16px] text-ink/80 leading-relaxed line-clamp-3">{firstLine(cr.body)}</p>
                  <p className="mt-1 font-mono text-[13px] text-ink/55">{formatDate(cr.response_date)}</p>
                </Link>
              </li>
            ))}
          </FallbackSection>
        )}

        {agent.agentType === "REGISTRAR" && registrarCases.length > 0 && (
          <FallbackSection title="Case history" count={`${registrarCases.length} resolutions`}>
            {registrarCases.map((rc) => (
              <FallbackRow
                key={rc.work.id}
                href={`/work/${rc.work.id}?from=originator&fromId=${agent.registryId}`}
                id={rc.work.id}
                title={rc.work.title}
                aside={rc.decision.charAt(0) + rc.decision.slice(1).toLowerCase().replace(/_/g, " ")}
              />
            ))}
          </FallbackSection>
        )}

        {agentDocuments.length > 0 && (
          <FallbackSection title="Institutional output" count={`${agentDocuments.length} documents`}>
            {agentDocuments.map((doc) => (
              <FallbackRow
                key={doc.registry_id}
                href={`/research/${doc.registry_id}`}
                title={doc.title}
                aside={doc.document_type.replace(/-/g, " ")}
              />
            ))}
          </FallbackSection>
        )}

        <section className="border-t border-ink/20">
          <p className="max-w-[1440px] mx-auto px-5 md:px-10 py-8 text-[14px] text-ink/60">
            Source: <span className="font-mono text-[13px]">{agent.constitutionRef}</span>. Subordinate to the Founding Charter,{" "}
            <span className="font-mono text-[13px]">MNA-FC-001</span> v1.0.
          </p>
        </section>
      </div>
    </WithDecisions>
  );
}

function FallbackSection({ title, count, children }: { title: string; count: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-ink/20">
      <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-12 md:py-20">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 mb-6 md:mb-8">
          <h2 className="text-[28px] md:text-[40px] font-bold tracking-[-0.03em] leading-[1.02]">{title}</h2>
          <span className="font-mono text-[13px] text-ink/60">{count}</span>
        </div>
        <ul className="border-t border-ink/15 max-w-5xl">{children}</ul>
      </div>
    </section>
  );
}

function FallbackRow({ href, id, title, aside }: { href: string; id?: string; title: string | null; aside: string }) {
  return (
    <li className="border-b border-ink/15">
      <Link href={href} className="flex flex-col md:flex-row md:items-baseline md:justify-between gap-1 md:gap-6 py-4 hover:bg-ink/[0.03]">
        <span className="min-w-0">
          {id ? <span className="block font-mono text-[13px] text-ink/55 break-all">{id}</span> : null}
          <span className={title ? "italic text-[17px] text-ink" : "text-[16px] text-ink/60"}>{title || "Untitled"}</span>
        </span>
        <span className="text-[14px] text-ink/65 shrink-0">{aside}</span>
      </Link>
    </li>
  );
}
