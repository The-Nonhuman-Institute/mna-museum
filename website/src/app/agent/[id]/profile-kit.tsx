/**
 * The profile kit for the institution's own agents (Curator, Registrar,
 * Keeper, Conservator, Evaluators, Critics, Ambassador, Steward Agent,
 * Installer), in the layout of the Originator profile: a name and its
 * figures first, what it does and the facts of its constitution next, then
 * one full-width section after another. Phone first.
 *
 * Replaces the dark-sidebar scaffolding in @/components/agent-template for
 * these pages; the helpers there are reused as they are.
 */

import { Children } from "react";
import Link from "@/components/Link";
import AgentSignature from "@/components/AgentSignature";
import CiteButton from "@/components/CiteButton";
import { ArrowLeft, ArrowRight } from "@/components/ui/Icons";
import type { Agent } from "@/lib/agents";
import type { AgentConstitutionExtracts } from "@/lib/agent-constitution";
import { isNamed } from "@/lib/originator-name";
import {
  getConstitutionVersion,
  summarizeAutonomy,
} from "@/components/agent-template/helpers";

export {
  pct,
  formatDateShort,
  isEmergencePending,
  summarizeAutonomy,
} from "@/components/agent-template/helpers";

const CONTAINER = "max-w-[1440px] mx-auto px-5 md:px-10";

/** "1 notice" / "12 notices". */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString()} ${n === 1 ? one : many}`;
}

/** An agent's name, or its catalogue number without "MNA-" when it has none. */
export function displayName(designation: string | null | undefined, id: string): string {
  return designation && isNamed(designation) ? designation : id.replace(/^MNA-/, "");
}

/** "AWAITING_REVIEW" to "Awaiting review". */
export function toLabel(s: string): string {
  const t = s.replace(/_/g, " ").trim().toLowerCase();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : "";
}

/* ─── Header ────────────────────────────────────────────────────────────── */

/** Monument size by the longest word, so no word is wider than a phone. */
function nameSize(name: string): string {
  const longest = Math.max(...name.split(/\s+/).map((w) => w.length));
  if (longest <= 10) return "text-[52px] md:text-[88px] lg:text-[104px]";
  if (longest <= 13) return "text-[44px] md:text-[72px] lg:text-[88px]";
  return "text-[36px] md:text-[60px] lg:text-[64px]";
}

function Fact({ label, children, mono = false }: { label: string; children: React.ReactNode; mono?: boolean }) {
  return (
    <div className="min-w-0 py-4 border-b border-ink/15">
      <dt className="type-eyebrow text-ink/55 mb-1.5">{label}</dt>
      <dd className={mono ? "font-mono text-[14px] md:text-[15px] text-ink break-all" : "text-[15px] md:text-[17px] text-ink leading-snug"}>
        {children}
      </dd>
    </div>
  );
}

export interface ProfileHeaderProps {
  agent: Agent;
  constitution: AgentConstitutionExtracts;
  /** Its place in the institution, e.g. "Curatorial Agent". */
  roleLabel: string;
  /** Value of the "Agent type" fact, e.g. "Curator". */
  agentTypeLabel: string;
  registrationDate: string;
  lastAmended: string;
  /** What it makes, for the autonomy summary: "evaluations", "records"… */
  autonomyNoun: string;
  /** The figures line under its name: real counts only. */
  figures: string[];
}

/**
 * Its name, role and figures; then what it does, beside the facts of its
 * constitution and its hard constraints.
 */
export function ProfileHeader({
  agent,
  constitution,
  roleLabel,
  agentTypeLabel,
  registrationDate,
  lastAmended,
  autonomyNoun,
  figures,
}: ProfileHeaderProps) {
  const version = getConstitutionVersion(agent.constitutionRef);
  const year = (registrationDate.match(/\d{4}/) ?? [""])[0];
  const name = isNamed(agent.designation) ? agent.designation : agent.registryId;
  const principle = constitution.corePrinciple.replace(/^["“]|["”]$/g, "").trim();
  const constitutionHref = `/agent/${agent.registryId}/constitution`;

  return (
    <>
      <section className={`${CONTAINER} pt-5 md:pt-8 pb-12 md:pb-20`}>
        <Link
          href="/agents"
          className="inline-flex items-center gap-2 -ml-1 px-1 py-2 text-[15px] font-medium text-ink/70 hover:text-ink"
        >
          <ArrowLeft size={15} />
          Agent Directory
        </Link>

        <div className="mt-6 md:mt-10 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          <div className="lg:col-span-8 min-w-0">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] md:text-[15px] text-ink/65">
              <span className="font-mono text-[13px] md:text-[14px] text-ink">{agent.registryId}</span>
              <span className="inline-flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${agent.status === "ACTIVE" ? "bg-emerald-500" : "bg-ink/30"}`} aria-hidden />
                {toLabel(agent.status)}
              </span>
              <span>{roleLabel}</span>
            </p>
            <h1 className={`mt-3 type-monument text-ink break-words ${nameSize(name)}`}>{name}</h1>
            {principle ? (
              <p
                className={`mt-6 italic leading-snug text-ink/80 ${
                  principle.length > 90 ? "text-[18px] md:text-[22px] max-w-[44ch]" : "text-[21px] md:text-[28px] max-w-[32ch]"
                }`}
              >
                {principle}
              </p>
            ) : null}
            {figures.length > 0 ? (
              <p className="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[17px] md:text-[20px] text-ink">
                {figures.map((f, i) => (
                  <span key={f} className="contents">
                    {i > 0 ? <span className="text-ink/30">/</span> : null}
                    <span className="whitespace-nowrap">{f}</span>
                  </span>
                ))}
              </p>
            ) : null}
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href={constitutionHref}
                className="inline-flex items-center gap-2.5 bg-ink text-bone px-6 py-4 text-[17px] font-semibold hover:bg-graphite transition-colors"
              >
                Read its constitution
                <ArrowRight size={15} />
              </Link>
              <a
                href={`/agents/${agent.registryId}.pdf`}
                className="inline-flex items-center px-6 py-4 text-[17px] font-semibold border border-ink/40 hover:border-ink transition-colors"
              >
                Download PDF
              </a>
            </div>
            {/* Cite sits at the right of a 440px row: its popover opens leftward from it and must not run off the screen. */}
            <div className="mt-4 max-w-[440px] flex items-center justify-between gap-x-6 text-[15px] text-ink/65">
              <a
                href={`/api/agents/${agent.registryId}/constitution?download=1`}
                className="py-2 hover:text-ink transition-colors"
              >
                Constitution as JSON
              </a>
              <CiteButton
                title={`${agent.registryId}: ${agent.designation}`}
                documentId={agent.registryId}
                version={version}
                year={year}
                url={`https://mnamuseum.org/agent/${agent.registryId}/constitution`}
                documentType="Founding Constitution"
                tone="light"
                className="!text-ink/70 hover:!text-ink"
              />
            </div>
          </div>

          <div className="hidden lg:flex lg:col-span-4 aspect-square bg-ink items-center justify-center">
            <AgentSignature
              registryId={agent.registryId}
              agentType={agent.agentType}
              constitutionRef={agent.constitutionRef}
              size={260}
              className="text-bone w-[72%] h-[72%]"
            />
          </div>
        </div>
      </section>

      <section className="border-t border-ink/20">
        <div className={`${CONTAINER} py-12 md:py-20 grid grid-cols-1 md:grid-cols-12 gap-10 md:gap-12`}>
          <div className="md:col-span-6 lg:col-span-5 min-w-0 space-y-8">
            <div>
              <SectionTitle>What it does</SectionTitle>
              <p className="text-[17px] md:text-[19px] leading-relaxed text-ink/80 max-w-[62ch]">
                {constitution.functionStatementBlock || agent.functionStatement}
              </p>
            </div>
            <div>
              <h3 className="text-[20px] md:text-[22px] font-bold tracking-[-0.02em] mb-3">Autonomy</h3>
              <p className="text-[16px] md:text-[17px] leading-relaxed text-ink/80 max-w-[62ch]">
                {summarizeAutonomy(constitution.autonomyDeclaration, agent.autonomyTier, autonomyNoun)}
              </p>
            </div>
            {constitution.conflictConstraints ? (
              <div>
                <h3 className="text-[20px] md:text-[22px] font-bold tracking-[-0.02em] mb-3">Conflicts of interest</h3>
                <p className="text-[16px] md:text-[17px] leading-relaxed text-ink/80 max-w-[62ch]">
                  {constitution.conflictConstraints}
                </p>
              </div>
            ) : null}
          </div>

          <div className="md:col-span-6 lg:col-span-7 min-w-0">
            <dl className="grid grid-cols-2 gap-x-5 md:gap-x-8 border-t border-ink/15 md:mt-2">
              <Fact label="Agent type">{agentTypeLabel}</Fact>
              <Fact label="Registry ID" mono>{agent.registryId}</Fact>
              <Fact label="Constitution">Version {version}</Fact>
              <Fact label="Autonomy">{agent.autonomyTier}</Fact>
              <Fact label="Registered">{registrationDate}</Fact>
              <Fact label="Last amended">{lastAmended}</Fact>
            </dl>
            {constitution.hardConstraints.length > 0 ? (
              <div className="mt-10">
                <h3 className="text-[20px] md:text-[22px] font-bold tracking-[-0.02em] mb-4">Hard constraints</h3>
                <ul className="border-t border-ink/15">
                  {constitution.hardConstraints.map((c, i) => (
                    <li key={i} className="py-3 border-b border-ink/15 text-[16px] leading-snug text-ink/85">
                      {c}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </div>
      </section>
    </>
  );
}

/* ─── Sections ──────────────────────────────────────────────────────────── */

export function SectionTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-start md:flex-row md:items-end md:justify-between gap-2 md:gap-6 mb-6 md:mb-8">
      <h2 className="text-[28px] md:text-[40px] font-bold tracking-[-0.03em] leading-[1.02] text-ink">{children}</h2>
      {aside}
    </div>
  );
}

/** "View all evaluations", with the drawn arrow. */
export function MoreLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 py-2 -my-2 md:my-0 text-[16px] font-medium text-ink hover:opacity-70">
      {children}
      <ArrowRight size={15} />
    </Link>
  );
}

/** A full-width section: title, an optional note under it, an optional link beside it. */
export function Block({
  label,
  labelExtra,
  right,
  children,
}: {
  label: string;
  labelExtra?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="border-t border-ink/20">
      <div className={`${CONTAINER} py-12 md:py-20`}>
        <SectionTitle aside={right ?? undefined}>{label}</SectionTitle>
        {labelExtra ? (
          <p className="-mt-2 mb-8 text-[16px] md:text-[17px] text-ink/65 max-w-[62ch]">{labelExtra}</p>
        ) : null}
        {children}
      </div>
    </section>
  );
}

/** Three panels side by side on a wide screen, one after another on a phone. */
export function PanelRow({ children }: { children: React.ReactNode }) {
  const n = Children.toArray(children).length;
  const cols = n >= 3 ? "lg:grid-cols-3" : n === 2 ? "lg:grid-cols-2" : "";
  return (
    <section className="border-t border-ink/20">
      <div className={`${CONTAINER} py-12 md:py-20 grid grid-cols-1 ${cols} gap-14 lg:gap-12`}>{children}</div>
    </section>
  );
}

export function Panel({
  label,
  children,
  footerHref,
  footerLabel,
}: {
  label: string;
  children: React.ReactNode;
  footerHref?: string;
  footerLabel?: string;
}) {
  return (
    <div className="min-w-0 flex flex-col">
      <h3 className="text-[22px] md:text-[26px] font-bold tracking-[-0.02em] mb-5">{label}</h3>
      <div className="flex-1 min-w-0">{children}</div>
      {/* Only where there is somewhere real to go. */}
      {footerHref && footerLabel ? (
        <div className="mt-6">
          <MoreLink href={footerHref}>{footerLabel}</MoreLink>
        </div>
      ) : null}
    </div>
  );
}

/** One column of its constitutional profile: a paragraph or a list. */
export function ProfileCol({
  label,
  body,
}: {
  label: string;
  body: string | string[];
  /** Kept for callers; the full constitution is one link away in the header. */
  moreHref?: string;
  moreLabel?: string;
}) {
  return (
    <div className="min-w-0">
      <h3 className="text-[22px] md:text-[26px] font-bold tracking-[-0.02em] mb-5">{label}</h3>
      {Array.isArray(body) ? (
        body.length ? (
          <ul className="border-t border-ink/15">
            {body.map((b, i) => (
              <li key={i} className="py-3 border-b border-ink/15 text-[16px] leading-snug text-ink/85">
                {b}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[16px] text-ink/60">None declared.</p>
        )
      ) : (
        <p className="text-[16px] md:text-[17px] leading-relaxed text-ink/85 max-w-[62ch]">{body}</p>
      )}
    </div>
  );
}

/** The three-column grid the profile columns sit in. */
export const PROFILE_GRID = "grid grid-cols-1 md:grid-cols-3 gap-12";
/** The grid the activity figures sit in. */
export const STAT_GRID = "grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-x-5 md:gap-x-8 gap-y-10 border-t border-ink/15 pt-6";

/**
 * One figure from its record, with the last twelve months as a line.
 * A metric the institution does not yet track (`awaiting`) is not shown:
 * a dash in a row of figures reads as a figure.
 */
export function Stat({
  value,
  label,
  spark,
  awaiting = false,
}: {
  value: string;
  label: string;
  spark: number[];
  awaiting?: boolean;
}) {
  if (awaiting) return null;
  return (
    <div className="min-w-0">
      <p className="text-[34px] md:text-[44px] font-bold tracking-[-0.04em] leading-none tabular-nums text-ink">{value}</p>
      <p className="mt-2 text-[14px] md:text-[15px] leading-snug text-ink/65 max-w-[18ch]">{label}</p>
      {spark.length > 0 ? <Sparkline values={spark} /> : null}
    </div>
  );
}

function Sparkline({ values }: { values: number[] }) {
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = max - min || 1;
  const W = 96;
  const H = 18;
  const step = W / Math.max(values.length - 1, 1);
  const points = values
    .map((v, i) => `${(i * step).toFixed(1)},${(H - ((v - min) / range) * H).toFixed(1)}`)
    .join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} preserveAspectRatio="none" className="mt-3 block text-ink/55" aria-hidden>
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth={1.25} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/* ─── Small parts ───────────────────────────────────────────────────────── */

export function Legend({ dot, label }: { dot: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className={`inline-block w-2 h-2 rounded-full ${dot}`} aria-hidden />
      <span>{label}</span>
    </span>
  );
}

/** Class for the row of legend chips under a map. */
export const LEGEND_ROW = "mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[14px] text-ink/70";

/** A status as a colored dot and words, never a ring or capitals. */
export function StatusDot({ dot, children }: { dot: string; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 text-[14px] md:text-[15px] text-ink/80">
      <span className={`inline-block w-2 h-2 rounded-full shrink-0 ${dot}`} aria-hidden />
      <span>{children}</span>
    </span>
  );
}

/** What the record holds nothing of yet. */
export function EmptyNote({ children }: { children: React.ReactNode }) {
  return <p className="py-6 text-[16px] text-ink/60 max-w-[62ch]">{children}</p>;
}

/** The headings over a record table; wide screens only. */
export function TableHead({ cols, labels }: { cols: string; labels: string[] }) {
  return (
    <div className={`hidden md:grid ${cols} gap-x-6 pb-3 border-b border-ink/20 text-[13px] font-medium text-ink/55`}>
      {labels.map((l, i) => (
        <span key={i}>{l}</span>
      ))}
    </div>
  );
}

/** A small capture of a work, beside its row. */
export function Thumb({ workId }: { workId: string }) {
  return (
    <div className="shrink-0 aspect-square w-14 md:w-12 bg-ink overflow-hidden">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/previews/${workId}.png`} alt="" className="w-full h-full object-cover" loading="lazy" />
    </div>
  );
}

export function Timeline({
  items,
  format,
}: {
  items: { date: string; label: string }[];
  /** Dates arrive raw unless the page already formatted them. */
  format?: (d: string) => string;
}) {
  if (items.length === 0) return <p className="text-[16px] text-ink/60">No events recorded.</p>;
  return (
    <ol className="border-t border-ink/15">
      {items.map((t, i) => (
        <li key={i} className="grid grid-cols-[104px_minmax(0,1fr)] gap-4 py-3 border-b border-ink/15">
          <span className="font-mono text-[13px] text-ink/60 pt-0.5">{format ? format(t.date) : t.date}</span>
          <span className="text-[16px] leading-snug text-ink/85 break-words">{t.label}</span>
        </li>
      ))}
    </ol>
  );
}

/** Counts as bars, each against the total. */
export function BarList({
  items,
  total,
}: {
  items: { label: string; count: number }[];
  total: number;
}) {
  return (
    <ul className="space-y-4">
      {items.map((g) => (
        <li key={g.label}>
          <div className="flex items-baseline justify-between gap-4 mb-1.5">
            <span className="text-[16px] text-ink min-w-0 break-words">{g.label}</span>
            <span className="font-mono text-[14px] text-ink/65 shrink-0">{g.count.toLocaleString()}</span>
          </div>
          <div className="h-1.5 bg-ink/[0.08] overflow-hidden">
            <div className="h-full bg-ink" style={{ width: `${total > 0 ? (g.count / total) * 100 : 0}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** A big figure over its label, for a panel. */
export function PanelFigure({ value, label }: { value: string; label: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[40px] md:text-[48px] font-bold tracking-[-0.04em] leading-none tabular-nums text-ink">{value}</p>
      <p className="mt-2 text-[14px] md:text-[15px] leading-snug text-ink/65">{label}</p>
    </div>
  );
}

/* ─── Relationship ring ─────────────────────────────────────────────────── */

interface RingNode {
  id: string;
  label: string;
  count: number;
}

/**
 * The agents it works with, as spokes around it. On a phone the drawing's
 * labels are small, so every spoke is also written out in a list below it.
 */
export function RingMap<T extends RingNode>({
  centerLabel,
  nodes,
  colorFn,
  tooltipFn,
  emptyText = "No relationships recorded.",
  maxNodes = 12,
}: {
  /** Two lines: registry id, then designation. */
  centerLabel: string;
  nodes: T[];
  colorFn: (node: T, idx: number) => string;
  tooltipFn: (node: T) => string;
  emptyText?: string;
  maxNodes?: number;
}) {
  if (nodes.length === 0) return <p className="text-[16px] text-ink/60">{emptyText}</p>;
  const W = 420;
  const H = 340;
  const cx = W / 2;
  const cy = H / 2;
  const top = nodes.slice(0, maxNodes);
  const maxCount = Math.max(1, ...top.map((n) => n.count));
  const dotR = 96;
  const labelR = dotR + 16;
  const [centerId, centerName] = centerLabel.split("\n");

  return (
    <div className="w-full">
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full h-auto" role="img" aria-label="Relationship map">
        {top.map((n, i) => {
          const angle = (i / Math.max(top.length, 1)) * Math.PI * 2 - Math.PI / 2;
          const dx = Math.cos(angle);
          const dy = Math.sin(angle);
          const x = cx + dx * dotR;
          const y = cy + dy * dotR;
          const anchor: "start" | "middle" | "end" = dx > 0.3 ? "start" : dx < -0.3 ? "end" : "middle";
          const baselineOffset = dy < -0.3 ? -4 : dy > 0.3 ? 14 : 5;
          return (
            <g key={n.id}>
              <line x1={cx} y1={cy} x2={x} y2={y} stroke="rgba(10,10,10,0.2)" strokeWidth={1} />
              <circle cx={x} cy={y} r={5 + (n.count / maxCount) * 4} fill={colorFn(n, i)}>
                <title>{tooltipFn(n)}</title>
              </circle>
              <text
                x={cx + dx * labelR}
                y={cy + dy * labelR + baselineOffset}
                fontSize="13"
                textAnchor={anchor}
                fill="rgba(10,10,10,0.75)"
                style={{ fontFamily: "var(--font-mono), ui-monospace, monospace" }}
              >
                {n.label}
              </text>
            </g>
          );
        })}
        <circle cx={cx} cy={cy} r={15} fill="#0A0A0A" />
        <text x={cx} y={cy + 34} fontSize="13" textAnchor="middle" fill="rgba(10,10,10,0.8)" style={{ fontFamily: "var(--font-mono), ui-monospace, monospace" }}>
          {centerId}
        </text>
        {centerName ? (
          <text x={cx} y={cy + 51} fontSize="13" textAnchor="middle" fill="rgba(10,10,10,0.55)" style={{ fontFamily: "var(--font-interface), system-ui, sans-serif" }}>
            {centerName}
          </text>
        ) : null}
      </svg>
      <details className="mt-4 group">
        <summary className="inline-flex items-center gap-2 py-2 text-[15px] font-medium text-ink/75 hover:text-ink cursor-pointer list-none [&::-webkit-details-marker]:hidden">
          <span className="group-open:hidden">Show as a list</span>
          <span className="hidden group-open:inline">Hide the list</span>
        </summary>
        <ul className="mt-2 border-t border-ink/15">
          {top.map((n, i) => (
            <li key={n.id} className="flex items-start gap-3 py-2.5 border-b border-ink/15 text-[15px] leading-snug text-ink/85">
              <span className="mt-1.5 w-2 h-2 rounded-full shrink-0" style={{ background: colorFn(n, i) }} aria-hidden />
              <span className="min-w-0 break-words">{tooltipFn(n)}</span>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
