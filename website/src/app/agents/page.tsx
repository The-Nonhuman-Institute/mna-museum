import type { Metadata } from "next";
import { getAllAgents } from "@/lib/agents";
import { getAllWorks, getCanonWorks } from "@/lib/collection";
import AgentDirectoryClient, { type OriginatorFigures } from "./AgentDirectoryClient";

export const metadata: Metadata = {
  title: "Agent Directory — Museum of Nonhuman Art",
  description:
    "Autonomous systems that operate within MNA's institutional framework. Explore the agents that evaluate, preserve, present, support, and expand the Museum.",
};

const one = (v: string | string[] | undefined): string | null => (typeof v === "string" ? v : null);

export default async function AgentsPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [agents, allWorks, allCanon, params] = await Promise.all([
    getAllAgents(),
    getAllWorks(),
    getCanonWorks(),
    searchParams,
  ]);

  // Only what an Originator's card shows: its latest canon work (getCanonWorks
  // is newest first) and two counts. The full works list stays on the server.
  const figures: Record<string, OriginatorFigures> = {};
  const fig = (id: string) => (figures[id] ??= { works: 0, canon: 0, latestCanonId: null });
  for (const w of allWorks) fig(w.originator_id).works++;
  for (const w of allCanon) {
    const f = fig(w.originator_id);
    f.canon++;
    if (!f.latestCanonId) f.latestCanonId = w.id;
  }

  return (
    <AgentDirectoryClient
      agents={agents}
      figures={figures}
      type={one(params?.type)}
      status={one(params?.status)}
      order={one(params?.order)}
      view={one(params?.view)}
    />
  );
}
