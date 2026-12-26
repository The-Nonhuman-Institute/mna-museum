"use client";

/* Spatial view of the Canon (prototype, Dec 2026).
 *
 * The works stand in a row that recedes into a quiet hall. The work you
 * have stopped at turns to face you, square and full size, and after a
 * moment the real work mounts in place of its capture, so up close you are
 * always looking at the work itself. Works still waiting in the row are
 * captures, turned at an angle, the way you see the next works down a room.
 *
 * Everything is CSS 3D: the works stay real web pages, nothing is rendered
 * into a texture, and it runs on an ordinary phone. With reduced motion the
 * works change place without travelling. The hall is drawn, not
 * photographed: a floor, a horizon and a pool of light, nothing that
 * competes with the art.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "@/components/Link";
import type { Work } from "@/lib/collection";
import WorkDisplay from "@/components/WorkDisplay";
import GalleryPreviewImg from "@/components/GalleryPreviewImg";
import { hasTitle, originatorName } from "@/lib/originator-name";
import { ArrowLeft, ArrowRight, ArrowUpRight, MenuIcon } from "@/components/ui/Icons";

const AHEAD = 5; // works drawn down the row
const BEHIND = 2; // works drawn behind you
const MOUNT_DELAY_MS = 750; // let the turn finish before the live work loads

function yearOf(w: Work): string {
  return (w.canon_date || w.created_at || "").slice(0, 4);
}

function Capture({ work }: { work: Work }) {
  const isText = work.output_type === "text" || work.output_type === "ascii";
  return (
    <div className="w-full h-full [&_img]:w-full [&_img]:h-full [&_img]:object-contain">
      <GalleryPreviewImg
        src={`/previews/${work.id}.png`}
        alt=""
        workId={work.id}
        textPayload={isText ? work.output_payload : null}
        textOutputType={work.output_type === "ascii" ? "ascii" : work.output_type === "text" ? "text" : null}
      />
    </div>
  );
}

/** Where a work stands, given how far down the row it is from you. */
function placement(d: number, narrow: boolean): { transform: string; opacity: number; z: number } {
  if (d === 0) {
    return {
      transform: `translate3d(calc(var(--s) * ${narrow ? 0 : -0.42}), 0, 0) rotateY(0deg)`,
      opacity: 1,
      z: 100,
    };
  }
  if (d > 0) {
    const x = narrow ? 0.9 + (d - 1) * 0.32 : 0.72 + (d - 1) * 0.36;
    const z = -(480 + (d - 1) * 330);
    return {
      transform: `translate3d(calc(var(--s) * ${x}), 0, ${z}px) rotateY(-44deg)`,
      opacity: d > AHEAD - 1 ? 0 : 1 - (d - 1) * 0.12,
      z: 100 - d,
    };
  }
  const n = -d;
  const x = narrow ? -0.9 - (n - 1) * 0.32 : -1.5 - (n - 1) * 0.32;
  return {
    transform: `translate3d(calc(var(--s) * ${x}), 0, ${-(520 + (n - 1) * 330)}px) rotateY(44deg)`,
    opacity: n > BEHIND - 1 ? 0 : 0.45,
    z: 100 - n,
  };
}

export default function SpatialView({
  works,
  hrefFor,
  onList,
}: {
  works: Work[];
  hrefFor: (id: string) => string;
  onList: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [live, setLive] = useState<string | null>(null);
  const [narrow, setNarrow] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const touchX = useRef<number | null>(null);

  const total = works.length;
  const current = works[index];

  const go = useCallback(
    (i: number) => setIndex(() => Math.max(0, Math.min(total - 1, i))),
    [total],
  );

  // The live work mounts only once you have stopped at it.
  useEffect(() => {
    setLive(null);
    if (!current) return;
    const t = setTimeout(() => setLive(current.id), MOUNT_DELAY_MS);
    return () => clearTimeout(t);
  }, [current]);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const set = () => setNarrow(mq.matches);
    set();
    mq.addEventListener("change", set);
    return () => mq.removeEventListener("change", set);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (e.key === "ArrowRight") { e.preventDefault(); go(index + 1); }
      if (e.key === "ArrowLeft") { e.preventDefault(); go(index - 1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, index]);

  if (!current) {
    return (
      <section className="bg-ink text-mna-white">
        <p className="max-w-[1440px] mx-auto px-5 md:px-10 py-24 text-[17px] text-mna-white/70">
          No works match these filters.
        </p>
      </section>
    );
  }

  const from = Math.max(0, index - BEHIND);
  const to = Math.min(total - 1, index + AHEAD);
  const segments = Math.min(12, total);
  const activeSegment = total <= 1 ? 0 : Math.round((index / (total - 1)) * (segments - 1));

  return (
    <section
      aria-roledescription="spatial gallery"
      aria-label="The Canon, one work at a time"
      className="relative bg-ink text-mna-white overflow-hidden select-none"
    >
      <div
        ref={stageRef}
        className="relative h-[calc(100svh-64px-136px-75px)] md:h-[calc(100svh-76px-60px-75px)] min-h-[420px] md:min-h-[520px] [--s:min(76vw,44svh)] md:[--s:min(50svh,40vw,600px)]"
        style={{ perspective: "1700px", perspectiveOrigin: "50% 42%" }}
        onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => {
          if (touchX.current === null) return;
          const dx = e.changedTouches[0].clientX - touchX.current;
          if (Math.abs(dx) > 40) go(index + (dx < 0 ? 1 : -1));
          touchX.current = null;
        }}
      >
        {/* The hall: wall, a skylight's wash, the floor's seams, a pool of light. */}
        <div aria-hidden className="absolute inset-0 bg-[linear-gradient(#171818_0%,#111212_58%,#0b0c0c_58%,#080909_100%)]" />
        <div aria-hidden className="absolute inset-x-0 top-0 h-[60%] bg-[radial-gradient(ellipse_60%_70%_at_50%_-10%,rgba(231,229,223,0.10),transparent_70%)]" />
        <div aria-hidden className="absolute inset-x-0 top-[58%] h-px bg-mna-white/[0.07]" />
        <div
          aria-hidden
          className="absolute left-1/2 top-[58%] w-[400%] h-[160%] -translate-x-1/2 origin-top [mask-image:linear-gradient(to_bottom,transparent,black_25%,black_60%,transparent)]"
          style={{
            transform: "translateX(-50%) rotateX(84deg)",
            backgroundImage:
              "repeating-linear-gradient(90deg, rgba(231,229,223,0.035) 0 1px, transparent 1px 260px), repeating-linear-gradient(0deg, rgba(231,229,223,0.03) 0 1px, transparent 1px 260px)",
          }}
        />
        <div
          aria-hidden
          className="absolute top-[52%] h-[40%] w-[calc(var(--s)*1.9)] left-1/2 bg-[radial-gradient(ellipse_at_50%_40%,rgba(231,229,223,0.09),transparent_65%)] transition-transform duration-700 motion-reduce:transition-none"
          style={{ transform: `translateX(calc(-50% + var(--s) * ${narrow ? 0 : -0.42}))` }}
        />

        {/* The row of works. */}
        <div className="absolute inset-0" style={{ transformStyle: "preserve-3d" }}>
          {works.slice(from, to + 1).map((w, k) => {
            const i = from + k;
            const d = i - index;
            const p = placement(d, narrow);
            const isCurrent = d === 0;
            return (
              <div
                key={w.id}
                className="absolute left-1/2 top-[9%] md:top-[8%] w-[var(--s)] -ml-[calc(var(--s)/2)] transition-[transform,opacity] duration-[900ms] ease-[cubic-bezier(.2,.7,.1,1)] motion-reduce:transition-none"
                style={{ transform: p.transform, opacity: p.opacity, zIndex: p.z, transformStyle: "preserve-3d" }}
                aria-hidden={!isCurrent}
              >
                <div
                  className={`relative aspect-square bg-ink overflow-hidden shadow-[0_40px_80px_-30px_rgba(0,0,0,0.9)] ${
                    isCurrent ? "ring-1 ring-mna-white/10" : "ring-1 ring-mna-white/[0.06] cursor-pointer"
                  }`}
                  onClick={isCurrent ? undefined : () => go(i)}
                >
                  {isCurrent && live === w.id ? (
                    <div className="absolute inset-0 [&>*]:w-full [&>*]:h-full [&_svg]:w-full [&_svg]:h-full [&_img]:w-full [&_img]:h-full [&_img]:object-contain [&_iframe]:w-full [&_iframe]:h-full [&_canvas]:w-full [&_canvas]:h-full">
                      <WorkDisplay work={w} size="detail" showPlacard={false} framed={false} />
                    </div>
                  ) : (
                    <Capture work={w} />
                  )}
                </div>

                {/* The plinth label travels with its work. */}
                <div className="mt-[calc(var(--s)*0.035)] bg-[#1b1c1b] border border-mna-white/[0.06] px-[calc(var(--s)*0.04)] py-[calc(var(--s)*0.03)] flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="flex items-baseline gap-2.5">
                      <span className="signal-mark shrink-0 translate-y-[-1px]" aria-hidden />
                      {hasTitle(w.title) ? (
                        <span className="font-display italic text-[clamp(17px,calc(var(--s)*0.045),26px)] leading-tight truncate">
                          {w.title}
                        </span>
                      ) : (
                        <span className="type-catalogue !text-[clamp(13px,calc(var(--s)*0.03),16px)] truncate">{w.id}</span>
                      )}
                    </p>
                    <p className="mt-1 text-[clamp(13px,calc(var(--s)*0.028),16px)] text-mna-white/75 truncate">
                      {originatorName(w.originator_name, w.originator_id)}
                    </p>
                    {hasTitle(w.title) ? (
                      <p className="mt-1 type-catalogue !text-[clamp(11px,calc(var(--s)*0.022),13px)] text-mna-white/50 truncate">{w.id}</p>
                    ) : null}
                  </div>
                  <span className="shrink-0 text-[clamp(12px,calc(var(--s)*0.026),15px)] text-mna-white/60">{yearOf(w)}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Controls. */}
      <div className="relative border-t border-mna-white/10">
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 h-[74px] grid grid-cols-[auto_1fr_auto] sm:grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4">
          <button
            type="button"
            onClick={onList}
            className="justify-self-start inline-flex items-center gap-2.5 px-3 py-2.5 -ml-3 text-[15px] text-mna-white/80 hover:text-mna-white"
          >
            <MenuIcon size={16} />
            <span className="hidden sm:inline">View as list</span>
          </button>

          <div className="flex items-center justify-center gap-3 md:gap-6">
            <button
              type="button"
              onClick={() => go(index - 1)}
              disabled={index === 0}
              aria-label="Previous work"
              className="w-11 h-11 rounded-full border border-mna-white/40 inline-flex items-center justify-center hover:bg-mna-white hover:text-ink disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-mna-white transition-colors"
            >
              <ArrowLeft size={16} />
            </button>
            <div className="flex flex-col items-center gap-2 min-w-[84px] sm:min-w-[132px]">
              <p className="type-catalogue !text-[13px] text-mna-white/80" aria-live="polite">
                {String(index + 1).padStart(2, "0")} of {String(total).padStart(2, "0")}
              </p>
              <div className="hidden sm:flex gap-1.5" aria-hidden>
                {Array.from({ length: segments }, (_, s) => (
                  <span key={s} className={`h-[2px] ${s === activeSegment ? "w-7 bg-signal" : "w-3.5 bg-mna-white/30"}`} />
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => go(index + 1)}
              disabled={index === total - 1}
              aria-label="Next work"
              className="w-11 h-11 rounded-full border border-mna-white/40 inline-flex items-center justify-center hover:bg-mna-white hover:text-ink disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-mna-white transition-colors"
            >
              <ArrowRight size={16} />
            </button>
          </div>

          <Link
            href={hrefFor(current.id)}
            className="justify-self-end inline-flex items-center gap-2.5 border border-mna-white/60 px-3.5 sm:px-4 py-3 sm:py-2.5 text-[15px] font-medium hover:bg-mna-white hover:text-ink transition-colors"
          >
            <span className="hidden sm:inline">Open the work</span>
            <span className="sr-only sm:hidden">Open the work</span>
            <ArrowUpRight size={14} />
          </Link>
        </div>
      </div>
    </section>
  );
}
