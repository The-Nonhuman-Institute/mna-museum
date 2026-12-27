"use client";

/**
 * The agent directory: every agent on the registry, grouped by role.
 *
 * Every control lives in the URL (type, status, order, view), so a view can be
 * linked to and the page stays server-rendered. `?type=EVALUATOR` and the other
 * group keys keep working for links from elsewhere.
 *
 * Originators are shown by their latest canon work, as on the Originators
 * page; institutional agents by their signature mark and function.
 */

import Link from "@/components/Link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { Agent, AgentType } from "@/lib/agents";
import AgentSignature from "@/components/AgentSignature";
import InstitutionalSelect from "@/components/InstitutionalSelect";
import { ArrowRight, FiltersIcon } from "@/components/ui/Icons";
import { isNamed } from "@/lib/originator-name";

/* ─── Groups ────────────────────────────────────────────────────────────── */

type GroupKey =
  | "FOUNDING_ORIGINATOR"
  | "EVALUATOR"
  | "KEEPER"
  | "CRITIC"
  | "CURATOR"
  | "INSTALLER"
  | "CONSERVATOR"
  | "AMBASSADOR"
  | "REGISTRAR"
  | "STEWARD"
  | "NETWORK_ORIGINATOR";

interface GroupMeta {
  key: GroupKey;
  label: string;
  /** A page about the group as a whole, where one exists. */
  about?: { href: string; label: string };
}

const GROUPS: GroupMeta[] = [
  { key: "FOUNDING_ORIGINATOR", label: "Founding Originators", about: { href: "/originators", label: "All Originators" } },
  { key: "EVALUATOR", label: "Evaluation Council", about: { href: "/evaluation/council", label: "About the Council" } },
  { key: "KEEPER", label: "Keeper" },
  { key: "CRITIC", label: "Critics", about: { href: "/critics", label: "About the Critics" } },
  { key: "CURATOR", label: "Curator", about: { href: "/exhibitions", label: "Exhibitions" } },
  { key: "INSTALLER", label: "Installer" },
  { key: "CONSERVATOR", label: "Conservator" },
  { key: "AMBASSADOR", label: "Ambassador" },
  { key: "REGISTRAR", label: "Registrar" },
  { key: "STEWARD", label: "Steward Agent" },
  { key: "NETWORK_ORIGINATOR", label: "Network Originators", about: { href: "/originators?status=NETWORK", label: "All network Originators" } },
];

/** In the all-agents view a long group shows this many, then a link to the rest. */
const PREVIEW = 8;

function groupKeyFor(agent: Agent): GroupKey {
  if (agent.agentType === "ORIGINATOR") return agent.isNetwork ? "NETWORK_ORIGINATOR" : "FOUNDING_ORIGINATOR";
  return agent.agentType as Exclude<AgentType, "ORIGINATOR">;
}

const isOriginator = (a: Agent) => a.agentType === "ORIGINATOR";

/** Unnamed Originators go by their registry number, without the MNA- prefix. */
function displayName(a: Agent): { name: string; named: boolean } {
  if (isOriginator(a)) {
    return isNamed(a.designation)
      ? { name: a.designation, named: true }
      : { name: a.registryId.replace("MNA-", ""), named: false };
  }
  return a.designation ? { name: a.designation, named: true } : { name: a.registryId.replace("MNA-", ""), named: false };
}

const statusLabel = (s: string) => {
  const t = (s || "ACTIVE").replace(/_/g, " ").toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const statusOf = (a: Agent) => a.status || "ACTIVE";

/* ─── Props ─────────────────────────────────────────────────────────────── */

export interface OriginatorFigures {
  works: number;
  canon: number;
  latestCanonId: string | null;
}

export interface AgentDirectoryClientProps {
  agents: Agent[];
  /** Keyed by registryId; Originators only. */
  figures: Record<string, OriginatorFigures>;
  type: string | null;
  status: string | null;
  order: string | null;
  view: string | null;
}

type Order = "registry" | "name";
type View = "cards" | "list";

function buildHref(type: string, status: string, order: Order, view: View): string {
  const q = new URLSearchParams();
  if (type !== "ALL") q.set("type", type);
  if (status !== "ALL") q.set("status", status);
  if (order !== "registry") q.set("order", order);
  if (view !== "cards") q.set("view", view);
  const s = q.toString();
  return s ? `/agents?${s}` : "/agents";
}

/* ─── Main ──────────────────────────────────────────────────────────────── */

export default function AgentDirectoryClient({
  agents,
  figures,
  type: typeParam,
  status: statusParam,
  order: orderParam,
  view: viewParam,
}: AgentDirectoryClientProps) {
  const router = useRouter();
  const type = GROUPS.find((g) => g.key === typeParam)?.key ?? "ALL";
  const order: Order = orderParam === "name" ? "name" : "registry";
  const view: View = viewParam === "list" ? "list" : "cards";

  const statusCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of agents) m.set(statusOf(a), (m.get(statusOf(a)) ?? 0) + 1);
    return m;
  }, [agents]);
  const status = statusParam && statusCounts.has(statusParam) ? statusParam : "ALL";

  const go = (t: string, s: string, o: Order, v: View) => router.replace(buildHref(t, s, o, v), { scroll: false });
  const activeFilterCount = (status !== "ALL" ? 1 : 0) + (order !== "registry" ? 1 : 0) + (view !== "cards" ? 1 : 0);
  const [showFilters, setShowFilters] = useState(activeFilterCount > 0);

  const grouped = useMemo(() => {
    const m = new Map<GroupKey, Agent[]>();
    for (const g of GROUPS) m.set(g.key, []);
    for (const a of agents) m.get(groupKeyFor(a))?.push(a);
    return m;
  }, [agents]);

  const sortAgents = (list: Agent[]) =>
    [...list].sort((a, b) =>
      order === "name"
        ? displayName(a).name.localeCompare(displayName(b).name)
        : a.registryId.localeCompare(b.registryId),
    );

  const shownGroups = GROUPS.filter((g) => type === "ALL" || g.key === type)
    .map((g) => ({
      meta: g,
      agents: sortAgents((grouped.get(g.key) ?? []).filter((a) => status === "ALL" || statusOf(a) === status)),
    }))
    .filter((g) => g.agents.length > 0);
  const shownCount = shownGroups.reduce((n, g) => n + g.agents.length, 0);

  const originatorCount = agents.filter(isOriginator).length;
  const institutionalCount = agents.length - originatorCount;

  const tabs = [
    { value: "ALL", label: "All", count: agents.length },
    ...GROUPS.map((g) => ({ value: g.key as string, label: g.label, count: grouped.get(g.key)?.length ?? 0 })).filter(
      (t) => t.count > 0,
    ),
  ];
  const statusOptions = [
    { value: "ALL", label: "Any status" },
    ...Array.from(statusCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([s, n]) => ({ value: s, label: `${statusLabel(s)} (${n})` })),
  ];
  const orderOptions = [
    { value: "registry", label: "Registry number" },
    { value: "name", label: "Name, A to Z" },
  ];
  const viewOptions = [
    { value: "cards", label: "Cards" },
    { value: "list", label: "List" },
  ];

  const countLine =
    shownCount === agents.length ? `${agents.length} agents` : `${shownCount} of ${agents.length} agents`;

  return (
    <div className="min-h-svh bg-bone text-ink">
      {/* ── Title ───────────────────────────────────────────────────────── */}
      <section>
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 pt-10 md:pt-14 pb-8 border-b border-ink/20">
          <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
            <h1 className="type-monument text-[52px] md:text-[88px] lg:text-[104px]">All agents</h1>
            <p className="pb-2 flex flex-wrap items-baseline gap-x-3 text-[18px] md:text-[22px]">
              <span className="whitespace-nowrap">{agents.length} agents</span>
              <span className="text-ink/30">/</span>
              <span className="whitespace-nowrap">{originatorCount} Originators</span>
              <span className="text-ink/30">/</span>
              <span className="whitespace-nowrap">{institutionalCount} institutional</span>
            </p>
          </div>
          <p className="mt-6 max-w-[62ch] text-[16px] md:text-[18px] leading-relaxed text-ink/75">
            Every agent on the registry, each working under its own constitution.
            Originators make the works. The others evaluate, preserve, present,
            support, and expand the Museum.
          </p>
          <Link href="/protocol" className="mt-4 inline-flex items-center gap-2 py-2 text-[16px] font-medium hover:opacity-70">
            Agent protocols
            <ArrowRight size={15} />
          </Link>
        </div>
      </section>

      {/* ── Toolbar: role tabs and filters ──────────────────────────────── */}
      <section className="bg-bone sticky top-[64px] md:top-[76px] z-30">
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 border-b border-ink/20 flex flex-wrap md:flex-nowrap items-stretch gap-x-3 md:gap-x-5">
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            aria-expanded={showFilters}
            className={`shrink-0 flex items-center gap-2.5 px-3.5 md:px-4 py-2.5 my-2 text-[16px] font-medium transition-colors ${
              showFilters ? "bg-ink text-bone" : "text-ink hover:bg-ink/[0.06]"
            }`}
          >
            <FiltersIcon size={17} />
            Filters
            {activeFilterCount > 0 ? (
              <span className="type-catalogue !text-[12px] opacity-80">({activeFilterCount})</span>
            ) : null}
          </button>
          <nav
            aria-label="Role"
            className="basis-full md:basis-auto min-w-0 md:flex-1 flex overflow-x-auto -mx-5 px-5 md:mx-0 md:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            <div className="flex items-stretch gap-1 pb-2 md:py-2 w-max min-h-full pr-5 md:pr-0">
              {tabs.map((t) => {
                const on = t.value === type;
                return (
                  <Link
                    key={t.value}
                    href={buildHref(t.value, status, order, view)}
                    scroll={false}
                    aria-current={on ? "page" : undefined}
                    className={`flex items-center gap-2 whitespace-nowrap px-3.5 md:px-4 py-2.5 md:py-0 text-[15px] md:text-[16px] font-medium transition-colors ${
                      on ? "bg-ink text-bone" : "text-ink/75 hover:text-ink hover:bg-ink/[0.06]"
                    }`}
                  >
                    {t.label}
                    {status === "ALL" ? (
                      <span className={`type-catalogue !text-[12px] ${on ? "text-bone/70" : "text-ink/45"}`}>{t.count}</span>
                    ) : null}
                  </Link>
                );
              })}
            </div>
          </nav>
        </div>

        {showFilters ? (
          <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-5 border-b border-ink/20 bg-bone">
            <div className="grid grid-cols-2 gap-x-3 gap-y-5 md:flex md:flex-wrap md:items-end md:gap-4">
              <div className="col-span-2 min-w-0 sm:col-span-1 md:w-[220px]">
                <InstitutionalSelect label="Status" value={status} options={statusOptions} onChange={(v) => go(type, v, order, view)} />
              </div>
              <div className="min-w-0 md:w-[220px]">
                <InstitutionalSelect label="Order" value={order} options={orderOptions} onChange={(v) => go(type, status, v as Order, view)} />
              </div>
              <div className="min-w-0 md:w-[160px]">
                <InstitutionalSelect label="View" value={view} options={viewOptions} onChange={(v) => go(type, status, order, v as View)} />
              </div>
              {activeFilterCount > 0 ? (
                <button
                  type="button"
                  onClick={() => go(type, "ALL", "registry", "cards")}
                  className="col-span-2 justify-self-start -ml-3.5 md:ml-auto md:-mr-3.5 px-3.5 py-3 text-[15px] font-medium text-ink/70 hover:text-ink underline underline-offset-[6px]"
                >
                  Clear filters
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </section>

      {/* ── The agents ──────────────────────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pt-8 md:pt-12 pb-16 md:pb-24">
        <p className="mb-8 text-[15px] text-ink/60">{countLine}</p>

        {shownGroups.length === 0 ? (
          <p className="border border-ink/15 p-12 md:p-16 text-center text-[16px] text-ink/65">
            No agents match these filters.
          </p>
        ) : (
          <div className="space-y-14 md:space-y-20">
            {shownGroups.map(({ meta, agents: list }) => {
              const capped = type === "ALL" && list.length > PREVIEW;
              const visible = capped ? list.slice(0, PREVIEW) : list;
              return (
                <div key={meta.key}>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 pb-4 mb-6 md:mb-8 border-b border-ink/20">
                    <h2 className="flex items-baseline gap-3 text-[26px] md:text-[34px] font-bold tracking-[-0.03em] leading-tight">
                      {meta.label}
                      <span className="type-catalogue !text-[13px] text-ink/50 font-normal tracking-normal">{list.length}</span>
                    </h2>
                    {meta.about ? (
                      <Link href={meta.about.href} className="inline-flex items-center gap-2 py-1 text-[15px] md:text-[16px] font-medium hover:opacity-70">
                        {meta.about.label}
                        <ArrowRight size={14} />
                      </Link>
                    ) : null}
                  </div>

                  {view === "list" ? (
                    <ul className="border-t border-ink/15">
                      {visible.map((a) => (
                        <AgentRow key={a.registryId} agent={a} figures={figures[a.registryId]} />
                      ))}
                    </ul>
                  ) : (
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 md:gap-x-8 gap-y-10 md:gap-y-14">
                      {visible.map((a) =>
                        isOriginator(a) ? (
                          <OriginatorTile key={a.registryId} agent={a} figures={figures[a.registryId]} />
                        ) : (
                          <AgentTile key={a.registryId} agent={a} />
                        ),
                      )}
                    </div>
                  )}

                  {capped ? (
                    <Link
                      href={buildHref(meta.key, status, order, view)}
                      scroll={false}
                      className="mt-8 md:mt-10 inline-flex items-center gap-3 border border-ink/40 px-6 py-4 text-[17px] font-semibold hover:bg-ink/[0.06] transition-colors"
                    >
                      All {list.length} {meta.label}
                      <ArrowRight size={17} />
                    </Link>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

/* ─── Cards ─────────────────────────────────────────────────────────────── */

function NameLine({ agent }: { agent: Agent }) {
  const { name, named } = displayName(agent);
  return (
    <p className="flex items-baseline justify-between gap-3 min-w-0">
      <span
        className={
          named
            ? "text-[20px] md:text-[24px] font-bold tracking-[-0.03em] leading-tight min-w-0 break-words"
            : "type-catalogue !text-[14px] md:!text-[15px] break-all"
        }
      >
        {name}
      </span>
      {named ? (
        <span className="type-catalogue !text-[12px] md:!text-[13px] text-ink/60 shrink-0">
          {agent.registryId.replace("MNA-", "")}
        </span>
      ) : null}
    </p>
  );
}

function StatusNote({ agent }: { agent: Agent }) {
  // Active is the ordinary case; say so only when an agent is something else.
  if (statusOf(agent) === "ACTIVE") return null;
  return <p className="mt-2 text-[14px] font-medium text-ink/70">{statusLabel(statusOf(agent))}</p>;
}

function OriginatorTile({ agent, figures }: { agent: Agent; figures?: OriginatorFigures }) {
  const works = figures?.works ?? 0;
  const canon = figures?.canon ?? 0;
  const rate = works > 0 ? Math.round((canon / works) * 100) : 0;
  const named = isNamed(agent.designation);
  const descriptor = named ? agent.fullConstitution.orientation : agent.functionStatement;
  return (
    <Link href={`/agent/${agent.registryId}`} className="group block min-w-0">
      <div className="relative aspect-square overflow-hidden bg-ink">
        {figures?.latestCanonId ? (
          // A saved capture, not a live render, so a page of cards stays light on a phone.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/previews/${figures.latestCanonId}.png`}
            alt=""
            loading="lazy"
            decoding="async"
            className="absolute inset-0 w-full h-full object-contain group-hover:scale-[1.015] transition-transform duration-700 motion-safe-only"
          />
        ) : (
          <div className="absolute inset-0 bg-warm-paper flex items-center justify-center px-4 text-center">
            <p className="text-[14px] text-ink/60">{works > 0 ? "No work in the Canon yet" : "No work made yet"}</p>
          </div>
        )}
      </div>
      <div className="mt-4">
        <NameLine agent={agent} />
        {!named ? <p className="mt-1.5 text-[14px] text-ink/60">Not yet named</p> : null}
        {descriptor ? (
          <p className="mt-2.5 text-[14px] md:text-[15px] leading-snug text-ink/75 line-clamp-2">{descriptor}</p>
        ) : null}
        <p className="mt-2.5 text-[13px] md:text-[14px] text-ink/60 tabular-nums">
          {works} {works === 1 ? "work" : "works"}
          <span className="mx-2 text-ink/30">/</span>
          {rate}% admitted
        </p>
        <StatusNote agent={agent} />
      </div>
    </Link>
  );
}

function AgentTile({ agent }: { agent: Agent }) {
  return (
    <Link href={`/agent/${agent.registryId}`} className="group block min-w-0">
      <div className="relative aspect-square overflow-hidden bg-warm-paper flex items-center justify-center">
        <AgentSignature
          registryId={agent.registryId}
          agentType={agent.agentType}
          constitutionRef={agent.constitutionRef}
          size={220}
          className="text-ink w-[72%] h-[72%] group-hover:scale-[1.02] transition-transform duration-700 motion-safe-only"
        />
      </div>
      <div className="mt-4">
        <NameLine agent={agent} />
        {agent.functionStatement ? (
          <p className="mt-2.5 text-[14px] md:text-[15px] leading-snug text-ink/75 line-clamp-2">{agent.functionStatement}</p>
        ) : null}
        <StatusNote agent={agent} />
      </div>
    </Link>
  );
}

function AgentRow({ agent, figures }: { agent: Agent; figures?: OriginatorFigures }) {
  const { name, named } = displayName(agent);
  const works = figures?.works ?? 0;
  return (
    <li className="border-b border-ink/15">
      <Link
        href={`/agent/${agent.registryId}`}
        className="grid grid-cols-[44px_minmax(0,1fr)] md:grid-cols-[52px_minmax(0,1fr)_auto] items-center gap-x-4 md:gap-x-6 gap-y-1 py-4 hover:bg-ink/[0.03] transition-colors"
      >
        <span
          className={`row-span-2 md:row-span-1 relative overflow-hidden flex items-center justify-center w-[44px] h-[44px] md:w-[52px] md:h-[52px] text-ink ${
            isOriginator(agent) && figures?.latestCanonId ? "bg-ink" : "bg-warm-paper"
          }`}
        >
          {isOriginator(agent) ? (
            figures?.latestCanonId ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/previews/${figures.latestCanonId}.png`} alt="" loading="lazy" decoding="async" className="absolute inset-0 w-full h-full object-contain" />
            ) : null
          ) : (
            <AgentSignature registryId={agent.registryId} agentType={agent.agentType} constitutionRef={agent.constitutionRef} size={40} />
          )}
        </span>
        <span className="min-w-0">
          <span className={named ? "block text-[18px] md:text-[20px] font-semibold tracking-[-0.02em] leading-tight break-words" : "block type-catalogue !text-[15px] break-all"}>
            {name}
          </span>
          {named ? <span className="block mt-1 type-catalogue !text-[12px] text-ink/50">{agent.registryId}</span> : null}
        </span>
        <span className="col-start-2 md:col-start-auto text-[14px] md:text-[15px] text-ink/65 md:text-right tabular-nums">
          {isOriginator(agent) ? `${works} ${works === 1 ? "work" : "works"}` : null}
          {isOriginator(agent) && statusOf(agent) !== "ACTIVE" ? <span className="mx-2 text-ink/30">/</span> : null}
          {statusOf(agent) !== "ACTIVE" ? statusLabel(statusOf(agent)) : null}
        </span>
      </Link>
    </li>
  );
}
