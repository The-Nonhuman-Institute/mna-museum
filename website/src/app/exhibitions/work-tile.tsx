import Link from "@/components/Link";
import type { Work } from "@/lib/collection";
import { isNamed } from "@/lib/originator-name";
import { workStatusText } from "./format";

/** Name for an Originator in running text: its chosen name, or its catalogue number. */
export function makerName(w: Pick<Work, "originator_name" | "originator_id">): string {
  return isNamed(w.originator_name) ? (w.originator_name as string).trim() : w.originator_id.replace(/^MNA-/, "");
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/**
 * One work in an exhibition, numbered by its place in the Curator's order.
 * Shows the saved capture; a work without one shows its catalogue number on
 * black rather than running live, so a phone never loads a whole show at once.
 */
export function ExhibitionWorkTile({
  work,
  index,
  hasPreview,
  href,
}: {
  work: Work;
  index: number;
  hasPreview: boolean;
  href: string;
}) {
  const title = (work.title || "").trim();
  return (
    <Link href={href} className="group block">
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-ink">
        {hasPreview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/previews/${work.id}.png`}
            alt={`${title || work.id}, by ${makerName(work)}`}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-contain"
          />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center type-catalogue text-mna-white/50">
            {work.id.replace(/^MNA-/, "")}
          </span>
        )}
      </div>
      <div className="mt-3 min-w-0">
        <p className="type-catalogue text-ink/50">{pad2(index + 1)}</p>
        {title ? (
          <p className="mt-1 italic text-[17px] md:text-[18px] leading-snug group-hover:opacity-70 line-clamp-2">{title}</p>
        ) : (
          <p className="mt-1 type-catalogue text-ink/80 group-hover:opacity-70">{work.id.replace(/^MNA-/, "")}</p>
        )}
        <p className="mt-1 text-[15px] leading-snug text-ink/65">
          <span className="whitespace-nowrap">{makerName(work)}</span>
          <span className="mx-2 text-ink/30">/</span>
          <span className="whitespace-nowrap">{workStatusText(work.canon_status)}</span>
        </p>
      </div>
    </Link>
  );
}
