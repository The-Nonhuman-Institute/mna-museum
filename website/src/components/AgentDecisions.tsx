/**
 * AgentDecisions — Recent Decisions panel for /agent/[id] surfaces.
 *
 * Renders an agent's most recent tick events and institutional
 * actions as a chronological section: observations (with their full
 * reflection), abstentions (with rationale), publications, intents,
 * and constitution amendments. Matches the bg-warm-paper / text-ink
 * vocabulary used by the other Recent / Record / History sections on
 * the agent profile pages.
 *
 * Pure presentational — the parent /agent/[id]/page.tsx server
 * component fetches the events via `fetchEventsForAgent` and passes
 * them in as a prop, so each specialized client just renders.
 */

import Link from "@/components/Link";
import { ArrowRight } from "@/components/ui/Icons";
import { EVENT_TYPE_LABELS, type LogEvent } from "@/lib/log";

interface AgentDecisionsProps {
  agentId: string;
  events: LogEvent[];
  /** "light" = bg-warm-paper / text-ink (default). "dark" = bg-ink / text-mna-white. */
  tone?: "light" | "dark";
}

const MONTHS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

/** "Dec 27, 2026" in UTC, so every visitor reads the same date. */
function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${MONTHS_SHORT[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

export default function AgentDecisions({
  agentId,
  events,
  tone = "light",
}: AgentDecisionsProps) {
  if (events.length === 0) return null;

  const isDark = tone === "dark";
  const sectionText = isDark ? "text-mna-white" : "text-ink";
  const rule = isDark ? "border-mna-white/20" : "border-ink/20";
  const row = isDark ? "border-mna-white/15" : "border-ink/15";
  const muted = isDark ? "text-mna-white/60" : "text-ink/60";
  const body = isDark ? "text-mna-white/85" : "text-ink/85";
  const link = isDark
    ? "underline underline-offset-4 decoration-mna-white/30 hover:decoration-mna-white"
    : "underline underline-offset-4 decoration-ink/25 hover:decoration-ink";

  return (
    <section className={`mb-14 ${sectionText}`}>
      <div className={`flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2 border-t ${rule} pt-5 mb-2`}>
        <h2 className="type-eyebrow opacity-80">Recent decisions</h2>
        <Link
          href={`/log?agent=${agentId}`}
          className={`inline-flex items-center gap-2 py-1 text-[15px] font-medium ${link}`}
        >
          View the full record
          <ArrowRight size={14} />
        </Link>
      </div>

      <ul>
        {events.map((event) => {
          const meta = event.metadata ?? {};
          const observation =
            typeof meta.observation === "string" ? meta.observation : null;
          const rationale =
            typeof meta.rationale === "string" ? meta.rationale : null;
          const label = EVENT_TYPE_LABELS[event.event_type] ?? event.event_type;

          return (
            <li key={event.id} className={`py-5 border-b ${row}`}>
              <p className={`flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[14px] ${muted}`}>
                <span className="type-catalogue !text-[14px] whitespace-nowrap">{formatDate(event.created_at)}</span>
                <span className="opacity-50">/</span>
                <span className={`font-semibold ${sectionText}`}>{label}</span>
                {event.work_id && (
                  <>
                    <span className="opacity-50">/</span>
                    <Link
                      href={`/work/${event.work_id}/provenance`}
                      className={`type-catalogue !text-[14px] break-all ${link}`}
                    >
                      {event.work_id.replace(/^MNA-/, "")}
                    </Link>
                  </>
                )}
              </p>
              <p className={`mt-2 text-[16px] md:text-[17px] leading-relaxed ${body} max-w-[70ch]`}>
                {event.description}
              </p>
              {observation && (
                <p className={`mt-3 text-[16px] leading-relaxed italic ${body} max-w-[70ch] pl-5`}>
                  {observation}
                </p>
              )}
              {rationale && !observation && (
                <p className={`mt-3 text-[15px] leading-relaxed italic ${muted} max-w-[70ch] pl-5`}>
                  {rationale}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
