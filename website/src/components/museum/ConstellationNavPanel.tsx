"use client";

/**
 * The lower-third panel that appears inside any gallery interior
 * (Chamber, Solo Hall, Exhibition Hall) when the visitor is gazing
 * at one of the cross-sky constellations. Mirrors the field's
 * GalleryLabel — same solid ink panel, the tinted gallery name and the
 * key affordance — so the navigation pattern is identical from any
 * vantage in the virtual museum. On touch screens it rises above the
 * movement joystick.
 *
 * Two differences from the field's GalleryLabel:
 *  - The aimed target can be the Archive (a *return*, not an enter).
 *    The eyebrow + verb change accordingly.
 *  - Each gallery interior may have richer or thinner state about
 *    what's featured in the other galleries — `subtitle` is optional.
 *  The galleries listen for E on desktop.
 */

import { KeyCap } from "@/app/museum/MuseumField";
import { ArrowLeft, ArrowRight } from "@/components/ui/Icons";
import {
  HUD_PANEL,
  HUD_EYEBROW,
  HUD_BUTTON_SMALL,
  hudBottomClass,
  hudCardWidthClass,
} from "@/app/museum/hud-styles";

export interface NavPanelTarget {
  id: string;
  /** Display name — "The Chamber", "Solo Exhibition Hall", etc. */
  name: string;
  /** Tint pulled from the matching constellation config so the panel
   *  takes on each gallery's color identity. */
  tint?: string;
  /** Optional one-line subtitle — e.g. the featured work title. */
  subtitle?: string | null;
  /** Route the panel's Enter affordance navigates to. */
  route: string;
  /** True when this target is the Archive (the way home). Changes the
   *  eyebrow to "RETURN · ARCHIVE" and the verb to "Return." */
  isReturn?: boolean;
}

interface ConstellationNavPanelProps {
  target: NavPanelTarget;
  isTouch: boolean;
  onActivate: () => void;
}

export default function ConstellationNavPanel({
  target,
  isTouch,
  onActivate,
}: ConstellationNavPanelProps) {
  const tint = target.tint ?? "#cdb798";
  const eyebrow = target.isReturn
    ? "Return · Archive"
    : "Constellation · Gallery";
  const verb = target.isReturn ? "Return" : "Enter";
  return (
    <div
      className={`pointer-events-none absolute left-1/2 -translate-x-1/2 z-20 ${hudBottomClass(isTouch)} ${hudCardWidthClass(isTouch)}`}
    >
      <div className={`pointer-events-auto ${HUD_PANEL} px-5 py-4 sm:px-6`}>
        <div className="flex items-center gap-2.5 mb-1.5">
          <span
            aria-hidden
            className="w-2 h-2 rounded-full"
            style={{ backgroundColor: tint, boxShadow: `0 0 8px ${tint}` }}
          />
          <p className={HUD_EYEBROW}>{eyebrow}</p>
        </div>
        <p
          className="text-[22px] font-bold leading-tight mb-1"
          style={{ color: tint }}
        >
          {target.name}
        </p>
        {target.subtitle ? (
          <p className="text-[15px] text-mna-white/75 mb-4">{target.subtitle}</p>
        ) : (
          <div className="mb-3" aria-hidden />
        )}
        <button type="button" onClick={onActivate} className={HUD_BUTTON_SMALL}>
          {isTouch ? (
            target.isReturn ? (
              <>
                <ArrowLeft size={15} />
                <span>Return to {target.name}</span>
              </>
            ) : (
              <>
                <span>Enter {target.name}</span>
                <ArrowRight size={15} />
              </>
            )
          ) : (
            <>
              <KeyCap label="E" />
              <span>{verb}</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
