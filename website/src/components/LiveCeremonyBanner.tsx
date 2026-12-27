"use client";

/**
 * LiveCeremonyBanner — overlay shown on /museum when a ceremony is
 * currently in progress. Sits above the WebGL canvas, deliberately
 * understated so it doesn't compete with the field; dismissible per
 * session.
 *
 * Server-rendered once per page load from getLiveCeremony(). The
 * banner is not live-updating — a ceremony that opens mid-session
 * will show on the next page load. That's deliberate: visitors who
 * are already in the field are already there; nudging them to leave
 * and rejoin a different gallery isn't the institutional behavior.
 */

import { useEffect, useRef, useState } from "react";
import Link from "@/components/Link";
import { ArrowRight, CloseIcon } from "@/components/ui/Icons";
import { ceremonyTypeLabel, type Ceremony } from "@/lib/ceremonies";
import { HUD_PANEL, HUD_EYEBROW, HUD_BUTTON_SMALL } from "@/app/museum/hud-styles";

/**
 * While the banner shows, its height (safe area included) is published
 * as --museum-banner-h on <html>; the field's top panels and map add it
 * to their top offset, so the banner never covers them. Cleared on
 * dismiss or unmount.
 */
const BANNER_VAR = "--museum-banner-h";

export default function LiveCeremonyBanner({ ceremony }: { ceremony: Ceremony }) {
  const [dismissed, setDismissed] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    const root = document.documentElement;
    if (dismissed || !el) {
      root.style.removeProperty(BANNER_VAR);
      return;
    }
    const publish = () => root.style.setProperty(BANNER_VAR, `${el.offsetHeight}px`);
    publish();
    const ro = new ResizeObserver(publish);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty(BANNER_VAR);
    };
  }, [dismissed]);

  if (dismissed) return null;

  const constellationRoute = ceremony.constellation
    ? CONSTELLATION_ROUTES[ceremony.constellation] ?? null
    : null;

  return (
    <div
      ref={ref}
      className="fixed top-0 left-0 right-0 z-[70] px-3 sm:px-4 pointer-events-none [html[data-museum-modal]_&]:hidden"
      style={{ paddingTop: "calc(0.75rem + env(safe-area-inset-top))" }}
    >
      <div
        className={`${HUD_PANEL} pointer-events-auto mx-auto max-w-[720px] flex flex-wrap items-center gap-x-4 gap-y-3 pl-4 pr-2 py-2`}
      >
        <div className="flex items-start gap-3 flex-1 min-w-[200px] py-1">
          <span className="relative flex h-2.5 w-2.5 shrink-0 mt-[5px]" aria-hidden>
            <span className="absolute inline-flex h-full w-full rounded-full bg-signal/70 motion-safe:animate-ping" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-signal" />
          </span>
          <div className="min-w-0">
            <p className={HUD_EYEBROW}>
              Live now · {ceremonyTypeLabel(ceremony.ceremony_type)}
            </p>
            <p className="text-[16px] font-semibold leading-snug text-mna-white break-words">
              {ceremony.title}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0 ml-auto">
          {constellationRoute ? (
            <Link href={constellationRoute} className={HUD_BUTTON_SMALL}>
              <span>Attend</span>
              <ArrowRight size={15} />
            </Link>
          ) : null}
          <Link
            href={`/events/${ceremony.id}`}
            className="inline-flex items-center px-3 py-2.5 text-[15px] font-medium text-mna-white/80 hover:text-mna-white"
          >
            Details
          </Link>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="inline-flex items-center justify-center w-11 h-11 text-mna-white/70 hover:text-mna-white"
            aria-label="Dismiss"
          >
            <CloseIcon size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}

const CONSTELLATION_ROUTES: Record<string, string> = {
  archive: "/museum",
  chamber: "/museum/gallery/chamber",
  solo_exhibition: "/museum/gallery/solo",
  exhibition: "/museum/gallery/exhibition",
};
