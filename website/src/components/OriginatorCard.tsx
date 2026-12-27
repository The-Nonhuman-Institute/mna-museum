import Link from "@/components/Link";
import type { Agent } from "@/lib/agents";
import type { Work } from "@/lib/collection";
import { isNamed } from "@/lib/originator-name";

interface OriginatorCardProps {
  agent: Agent;
  works: Work[];
  canonWorks: Work[];
}

const FOUNDING_IDS = [
  "MNA-OR-0001",
  "MNA-OR-0002",
  "MNA-OR-0003",
  "MNA-OR-0004",
  "MNA-OR-0005",
  "MNA-OR-0006",
];

export function isFounding(registryId: string): boolean {
  return FOUNDING_IDS.includes(registryId);
}

/**
 * An Originator in the gallery style: its latest canon work (the saved
 * capture, not a live render, so a page of cards stays light on a phone),
 * the name it chose, and plain figures.
 */
export default function OriginatorCard({ agent, works, canonWorks }: OriginatorCardProps) {
  const latest = canonWorks[0];
  const named = isNamed(agent.designation);
  const rate = works.length > 0 ? Math.round((canonWorks.length / works.length) * 100) : 0;
  const descriptor = named ? agent.fullConstitution.orientation : agent.functionStatement;

  return (
    <Link href={`/agent/${agent.registryId}`} className="group block min-w-0">
      <div className="relative aspect-square overflow-hidden bg-ink">
        {latest ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/previews/${latest.id}.png`}
            alt=""
            loading="lazy"
            decoding="async"
            className="absolute inset-0 w-full h-full object-contain group-hover:scale-[1.015] transition-transform duration-700 motion-safe-only"
          />
        ) : (
          <div className="absolute inset-0 bg-warm-paper flex items-center justify-center px-4 text-center">
            <p className="text-[14px] text-ink/60">
              {works.length > 0 ? "No work in the Canon yet" : "No work made yet"}
            </p>
          </div>
        )}
      </div>

      <div className="mt-4">
        <p className="flex items-baseline justify-between gap-3">
          <span className={named ? "text-[22px] md:text-[26px] font-bold tracking-[-0.03em] leading-none truncate" : "font-mono text-[14px] md:text-[15px] truncate"}>
            {named ? agent.designation : agent.registryId}
          </span>
          {named ? <span className="font-mono text-[11px] md:text-[12px] text-ink/50 shrink-0">{agent.registryId.replace("MNA-", "")}</span> : null}
        </p>
        {!named ? <p className="mt-1.5 text-[14px] text-ink/60">Not yet named</p> : null}
        {descriptor ? (
          <p className="mt-2.5 text-[14px] md:text-[15px] leading-snug text-ink/75 line-clamp-2">{descriptor}</p>
        ) : null}
        <p className="mt-2.5 text-[13px] md:text-[14px] text-ink/60 tabular-nums">
          {works.length} {works.length === 1 ? "work" : "works"}
          <span className="mx-2 text-ink/30">/</span>
          {rate}% admitted
        </p>
      </div>
    </Link>
  );
}
