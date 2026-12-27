/**
 * Shared overlay vocabulary for the 3D museum (field + galleries).
 *
 * The scene stays dark; everything laid over it is a solid ink panel
 * with white text, the way the home hero and the work page set text on
 * Void. No translucency-with-blur. Two families only: Inter Tight for
 * text, IBM Plex Mono (`type-catalogue`) for ids, dates and counts.
 */

import { isNamed } from "@/lib/originator-name";

/** A solid panel over the scene. */
export const HUD_PANEL = "bg-ink text-mna-white border border-mna-white/20";

/** A small label above a panel's title. */
export const HUD_EYEBROW = "type-eyebrow text-mna-white/60";

/** Ids, dates, counts. */
export const HUD_CATALOGUE = "type-catalogue !text-[13px] text-mna-white/70";

/** The one primary action on an overlay (Begin, View Full Record). */
export const HUD_BUTTON_PRIMARY =
  "inline-flex items-center justify-center gap-3 bg-bone text-ink px-6 py-4 text-[17px] font-semibold hover:bg-mna-white transition-colors";

/** A secondary action at full size. */
export const HUD_BUTTON_OUTLINE =
  "inline-flex items-center justify-center gap-2.5 border border-mna-white/40 text-mna-white px-6 py-4 text-[17px] font-semibold hover:border-mna-white transition-colors";

/** A compact action inside a HUD panel (Exit, Enter, Agent profile). */
export const HUD_BUTTON_SMALL =
  "inline-flex items-center gap-2 border border-mna-white/40 text-mna-white px-4 py-2.5 text-[15px] font-semibold leading-none hover:border-mna-white transition-colors";

/** A one-line hint (Click anywhere to resume). */
export const HUD_HINT = `${HUD_PANEL} px-4 py-2.5 text-[14px] leading-snug text-center text-mna-white/85`;

/**
 * Where bottom-center overlays sit. On touch screens the movement
 * joystick owns the lower-left corner (1.5rem in from the edge, 8rem
 * square, above the home indicator), so in portrait the card rises
 * above it, and on a short landscape screen it sits low but narrows to
 * the space between the joystick and the right edge's mirror. The
 * posture rules in globals.css still override these with !important on
 * folding screens.
 */
export function hudBottomClass(isTouch: boolean): string {
  return isTouch
    ? "bottom-[calc(10.5rem+env(safe-area-inset-bottom))] [@media(max-height:520px)]:bottom-[calc(1rem+env(safe-area-inset-bottom))]"
    : "bottom-[calc(3rem+env(safe-area-inset-bottom))]";
}

/** Width of a bottom-center card, kept clear of the joystick. */
export function hudCardWidthClass(isTouch: boolean): string {
  return isTouch
    ? "w-[calc(100vw-2rem)] max-w-[520px] [@media(max-height:520px)]:max-w-[min(520px,calc(100vw-22rem))]"
    : "w-[calc(100vw-2rem)] max-w-[520px]";
}

/** Top-left panel width on touch: leaves room for the field map at the
 *  top right (about 142px wide plus its 16px inset) at 375px. */
export const HUD_TOP_PANEL_TOUCH_WIDTH = "w-[calc(100vw-190px)] max-w-[260px]";

/** An Originator as overlays show it: the name it took, or its registry
 *  id without the "MNA-" prefix when it has not taken one. */
export function originatorDisplay(
  name: string | null | undefined,
  id: string,
): string {
  return isNamed(name) ? (name as string).trim() : id.replace(/^MNA-/, "");
}
