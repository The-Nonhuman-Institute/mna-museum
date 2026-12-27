/**
 * AgentBonesPanel — per-agent obligations summary.
 *
 * Rendered on every /agent/[id] page inside the warm-paper band (just
 * above Recent Decisions). Shows the agent's cadence obligations and
 * whether each is currently met, approaching, or behind.
 *
 * If the agent's role has no cadence obligations defined yet (e.g.
 * Evaluators, whose obligations are reactive), the panel collapses
 * to a small "no cadence obligations defined" note so the page
 * doesn't render an empty card.
 */

import Link from "@/components/Link";
import { ArrowRight } from "@/components/ui/Icons";
import type {
  AgentBoneState,
  BoneState,
  OutstandingResponse,
} from "@/lib/bones-detect";
import type { BoneStatus } from "@/lib/bones";

const STATUS_LABEL: Record<BoneStatus, string> = {
  current: "Current",
  approaching: "Approaching",
  behind: "Behind",
  unknown: "Unknown",
};

/* Status is said in words; the mark only repeats it. Behind carries the
   signal color, the same as on the State of the Institution page. */
function StatusWord({ status }: { status: BoneStatus }) {
  return (
    <span className={`inline-flex items-center gap-2 whitespace-nowrap text-[15px] font-semibold ${status === "behind" ? "text-signal-deep" : status === "current" ? "text-ink" : "text-ink/70"}`}>
      {status === "behind" ? (
        <span className="signal-mark" aria-hidden />
      ) : (
        <span
          className={`w-2 h-2 rounded-full ${status === "current" ? "bg-ink" : "border border-ink/60"}`}
          aria-hidden
        />
      )}
      {STATUS_LABEL[status]}
    </span>
  );
}

function daysLabel(n: number | null): string {
  if (n === null) return "never";
  if (n === 0) return "today";
  if (n === 1) return "1 day ago";
  return `${n} days ago`;
}

export default function AgentBonesPanel({ state }: { state: AgentBoneState }) {
  if (state.bones.length === 0 && state.outstanding.length === 0) {
    return (
      <div className="border-t border-ink/20 pt-5 text-[16px] text-ink/65">
        No obligations on this agent right now: no regular duties for this
        role and no responses outstanding.
      </div>
    );
  }

  return (
    <div className="border-t border-ink/20 pt-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2 mb-4">
        <h2 className="type-eyebrow text-ink/80">Obligations</h2>
        <Link
          href="/institution/state"
          className="inline-flex items-center gap-2 py-1 text-[15px] font-medium underline underline-offset-4 decoration-ink/25 hover:decoration-ink"
        >
          State of the Institution
          <ArrowRight size={14} />
        </Link>
      </div>
      {state.bones.length > 0 ? (
        <ul className="border-t border-ink/15">
          {state.bones.map((b) => (
            <BoneRow key={b.spec.id} bone={b} />
          ))}
        </ul>
      ) : null}
      {state.outstanding.length > 0 ? (
        <div className="mt-8">
          <h3 className="text-[17px] font-semibold">
            Outstanding responses{" "}
            <span className="type-catalogue !text-[15px] text-ink/60">{state.outstanding.length}</span>
          </h3>
          <ul className="mt-3 border-t border-ink/15">
            {state.outstanding.slice(0, 8).map((o, i) => (
              <OutstandingRow key={i} item={o} />
            ))}
          </ul>
          {state.outstanding.length > 8 ? (
            <p className="mt-3 text-[15px] text-ink/60">
              And {state.outstanding.length - 8} more, listed on the{" "}
              <Link href="/institution/state" className="underline underline-offset-4 decoration-ink/25 hover:decoration-ink">
                State of the Institution
              </Link>
              .
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function OutstandingRow({ item }: { item: OutstandingResponse }) {
  const overdue = Math.max(1, Math.round(item.daysSinceTrigger - item.spec.windowDays));
  return (
    <li className="border-b border-ink/15 py-3 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 sm:gap-6">
      <p className="min-w-0 text-[15px] md:text-[16px] text-ink/85 break-words">
        {item.spec.title}
        {item.triggerWorkId ? (
          <>
            <span className="text-ink/30 mx-2">/</span>
            <Link href={`/work/${item.triggerWorkId}`} className="type-catalogue !text-[14px] underline underline-offset-4 decoration-ink/25 hover:decoration-ink break-all">
              {item.triggerWorkId.replace(/^MNA-/, "")}
            </Link>
          </>
        ) : null}
      </p>
      <p className="shrink-0 text-[14px] text-ink/60 whitespace-nowrap">
        {item.status === "behind" ? (
          <span className="text-signal-deep font-semibold">
            <span className="type-catalogue !text-[14px]">{overdue}</span> {overdue === 1 ? "day" : "days"} overdue
          </span>
        ) : (
          "Due soon"
        )}
      </p>
    </li>
  );
}

function BoneRow({ bone }: { bone: BoneState }) {
  return (
    <li className="border-b border-ink/15 py-4 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1.5 sm:gap-6">
      <div className="min-w-0">
        <p className="text-[16px] md:text-[17px] font-medium">{bone.spec.title}</p>
        <p className="text-[14px] text-ink/60">
          Every <span className="type-catalogue !text-[14px]">{bone.spec.cadenceDays}</span>{" "}
          {bone.spec.cadenceDays === 1 ? "day" : "days"}
          <span className="text-ink/30 mx-2">/</span>
          last {daysLabel(bone.daysSince)}
        </p>
      </div>
      <StatusWord status={bone.status} />
    </li>
  );
}
