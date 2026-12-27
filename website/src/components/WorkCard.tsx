/**
 * WorkCard — the card for collection grids (Canon's Archive view, the
 * Archive's Index view). A square live tile, then a placard: catalogue id
 * (mono), italic title, Originator, and status / date / phase in words.
 * Status is said in words, never carried by a colored dot.
 */

import Link from "@/components/Link";
import type { Work } from "@/lib/collection";
import WorkDisplay from "./WorkDisplay";
import { withNavFrom, type NavSource } from "@/lib/nav-context";
import animatedWorks from "@/data/animated-works.json";
import { originatorLabelShort } from "@/lib/originator-name";

/**
 * Works that carry an animated WebP alongside their still preview.
 * A Set so a 90-card grid does not run a linear scan per card.
 */
const ANIMATED = new Set(animatedWorks as string[]);

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatDatePretty(dateStr: string): string {
  if (!dateStr) return "—";
  const [y, m, d] = dateStr.split("T")[0].split("-");
  if (!y || !m || !d) return dateStr;
  return `${MONTHS_SHORT[parseInt(m, 10) - 1]} ${parseInt(d, 10)}, ${y}`;
}

interface WorkCardProps {
  work: Work;
  /** Where the visitor is coming from, so the work detail can render a
   *  contextual back link. Omit to use the default fallback. */
  from?: NavSource;
  fromId?: string | number;
  /** Listing filter state, forwarded so the work page can return to it. */
  fromQs?: string;
}

function statusLabel(canon_status: string): string {
  switch (canon_status) {
    case "CANON":
      return "Canonized";
    case "REJECTED":
      return "Rejected";
    case "IN_REVIEW":
      return "Under review";
    default:
      return "Submitted";
  }
}

/** Format originator display — prefer short designation, fall back to id tail. */
function formatOriginator(work: Work): string {
  return originatorLabelShort(work.originator_name, work.originator_id);
}

export default function WorkCard({ work, from, fromId, fromQs }: WorkCardProps) {
  const displayDate = work.canon_date ?? work.submission_date;
  const titleText = work.title?.trim() || "Untitled";
  const originator = formatOriginator(work);
  const href = from
    ? withNavFrom(`/work/${work.id}`, from, fromId, fromQs)
    : `/work/${work.id}`;

  return (
    <Link
      href={href}
      className="group block bg-mna-white border border-ink/10 hover:border-ink/30 transition-colors"
    >
      {/* Square thumbnail tile — live renderer fills edge-to-edge.
          We deliberately put a transparent click-capture overlay above
          the renderer so clicks always land on the DOM and propagate
          to the enclosing <Link>, regardless of whether the iframe
          honors `pointer-events: none` (some sandboxed iframes don't,
          most notably on agent browsers like ChatGPT Atlas). */}
      <div className="relative bg-mna-white overflow-hidden aspect-square">
        <div className="absolute inset-0 [&>*]:w-full [&>*]:h-full [&_svg]:w-full [&_svg]:h-full [&_img]:w-full [&_img]:h-full [&_img]:object-cover [&_iframe]:w-full [&_iframe]:h-full [&_canvas]:w-full [&_canvas]:h-full">
          <WorkDisplay work={work} size="gallery" framed={false} />
        </div>
        {/* Hover-to-animate. Forty-four works move; a still frame of a
            durational work misrepresents it. Playing on hover rather than
            autoplaying keeps the archive still until a visitor attends to one
            work — an archive that moves on its own reads as a feed. The files
            are ~1KB each, so the eager fetch costs nothing. */}
        {ANIMATED.has(work.id) && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/previews/${work.id}.webp`}
            alt=""
            aria-hidden
            loading="lazy"
            className="absolute inset-0 z-[5] w-full h-full object-cover opacity-0 transition-opacity duration-300 motion-safe:group-hover:opacity-100 motion-reduce:hidden"
          />
        )}
        {/* Click-capture overlay — sits above the renderer to ensure
            navigation always works. */}
        <span className="absolute inset-0 z-10" aria-hidden />
      </div>

      {/* Placard: catalogue id in mono, the title in italic, then who made it
          and where it stands, all large enough to read on a phone. */}
      <div className="px-3 py-3 md:px-5 md:py-5">
        <p className="type-catalogue text-[12px] md:text-[13px] text-ink/60 mb-1.5 break-all">
          {work.id.replace(/^MNA-/, "")}
        </p>
        <h3 className="italic text-[16px] md:text-[18px] leading-snug text-ink mb-1 line-clamp-2">
          {titleText}
        </h3>
        <p className="text-[14px] md:text-[15px] text-ink/75 mb-2 truncate">{originator}</p>
        <p className="flex flex-wrap gap-x-2 text-[13px] md:text-[14px] text-ink/60">
          <span className="whitespace-nowrap">{statusLabel(work.canon_status)}</span>
          <span className="text-ink/30">/</span>
          <span className="type-catalogue whitespace-nowrap">{formatDatePretty(displayDate)}</span>
          <span className="text-ink/30">/</span>
          <span className="whitespace-nowrap">Phase {work.phase_at_submission || "I"}</span>
        </p>
      </div>
    </Link>
  );
}
