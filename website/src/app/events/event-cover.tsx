import type { Ceremony } from "@/lib/ceremonies";
import { ceremonyTypeLabel } from "@/lib/ceremonies";
import { getPreviewIndex } from "@/lib/previews";
import { coverWorkIdOf } from "./format";

/**
 * The picture for a ceremony: the preview of its anchor work (or the cover
 * work the Curator chose). Ceremonies with no work, such as anniversaries and
 * admissions, get a plain ink panel naming the kind of ceremony rather than an
 * invented image.
 */
export default function EventCover({
  ceremony,
  className = "aspect-[4/3]",
  label = true,
}: {
  ceremony: Ceremony;
  className?: string;
  /** Show the kind of ceremony on the plain panel. Off for small thumbnails. */
  label?: boolean;
}) {
  const id = coverWorkIdOf(ceremony);
  const src = id && getPreviewIndex().has(id) ? `/previews/${id}.png` : null;
  return (
    <div className={`w-full overflow-hidden bg-ink ${className}`}>
      {src ? (
        // Captured by the preview pipeline; plain <img> keeps these out of the
        // image-optimization quota.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" decoding="async" className="w-full h-full object-contain" />
      ) : label ? (
        <div className="w-full h-full flex items-end p-4 md:p-5">
          <span className="type-eyebrow text-bone/60">{ceremonyTypeLabel(ceremony.ceremony_type)}</span>
        </div>
      ) : null}
    </div>
  );
}
