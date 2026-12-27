"use client";

/**
 * The Founding Charter as a reading page.
 *
 * One continuous column of text, set for reading on a phone first. Navigation
 * is a sticky Contents bar under the site nav: it names the article on screen
 * and opens a list of every article. No side rail, so nothing stacks above the
 * text on a narrow screen.
 *
 * Article anchors keep their old ids (#article-i, #article-ii, ...), so links
 * into the Charter still land.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { type CharterArticle } from "@/lib/charter-data";
import { ChevronDown, CloseIcon } from "@/components/ui/Icons";

export interface CharterViewerProps {
  articles: CharterArticle[];
}

const sectionId = (a: CharterArticle) => `article-${a.num.toLowerCase()}`;

export default function CharterViewer({ articles }: CharterViewerProps) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [open, setOpen] = useState(false);
  const articleRefs = useRef<(HTMLElement | null)[]>([]);
  const barRef = useRef<HTMLDivElement>(null);

  /* Which article is being read: the last one whose top has passed the
     reading line just under the sticky bar. */
  useEffect(() => {
    const visible = new Set<number>();
    const obs = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const i = Number((e.target as HTMLElement).dataset.idx);
          if (e.isIntersecting) visible.add(i);
          else visible.delete(i);
        }
        if (visible.size > 0) setActiveIdx(Math.min(...Array.from(visible)));
      },
      { rootMargin: "-160px 0px -55% 0px", threshold: 0 },
    );
    articleRefs.current.forEach((el) => el && obs.observe(el));
    return () => obs.disconnect();
  }, [articles.length]);

  /* Close the Contents panel on Escape or a click outside it. */
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onDown = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onDown);
    };
  }, [open]);

  const goTo = useCallback(
    (idx: number) => {
      const a = articles[idx];
      const el = articleRefs.current[idx];
      setOpen(false);
      if (!a || !el) return;
      setActiveIdx(idx);
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      history.replaceState(null, "", `#${sectionId(a)}`);
    },
    [articles],
  );

  const active = articles[activeIdx] ?? articles[0];

  return (
    <>
      {/* ── Contents bar ────────────────────────────────────────────────── */}
      <div ref={barRef} className="bg-bone sticky top-[64px] md:top-[76px] z-30">
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 border-b border-ink/20">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls="charter-contents"
            className={`my-2 w-full md:w-auto md:min-w-[420px] max-w-full flex items-center gap-3 px-4 py-3 text-left transition-colors ${
              open ? "bg-ink text-bone" : "text-ink hover:bg-ink/[0.06]"
            }`}
          >
            <span className="shrink-0 text-[16px] font-semibold">Contents</span>
            {active ? (
              <span className={`min-w-0 flex-1 flex items-baseline gap-2 ${open ? "text-bone/75" : "text-ink/65"}`}>
                <span className="type-catalogue !text-[13px] shrink-0">{active.num}</span>
                <span className="truncate text-[15px]">{active.title}</span>
              </span>
            ) : (
              <span className="flex-1" />
            )}
            {open ? <CloseIcon size={16} className="shrink-0" /> : <ChevronDown size={16} className="shrink-0" />}
          </button>
        </div>

        {open ? (
          <div className="absolute left-0 right-0 top-full bg-bone border-b border-ink/20">
            <nav
              id="charter-contents"
              aria-label="Articles of the Charter"
              className="max-w-[1440px] mx-auto px-5 md:px-10 py-3 max-h-[min(70svh,560px)] overflow-y-auto overscroll-contain"
            >
              <ol className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-6">
                {articles.map((a, i) => {
                  const on = i === activeIdx;
                  return (
                    <li key={a.num}>
                      <a
                        href={`#${sectionId(a)}`}
                        onClick={(e) => {
                          e.preventDefault();
                          goTo(i);
                        }}
                        aria-current={on ? "location" : undefined}
                        className={`grid grid-cols-[48px_minmax(0,1fr)] items-baseline gap-2 px-3 py-3 transition-colors ${
                          on ? "bg-ink text-bone" : "text-ink hover:bg-ink/[0.06]"
                        }`}
                      >
                        <span className={`type-catalogue !text-[13px] ${on ? "text-bone/70" : "text-ink/50"}`}>
                          {a.num}
                        </span>
                        <span className="text-[16px] leading-snug">{a.title}</span>
                      </a>
                    </li>
                  );
                })}
              </ol>
            </nav>
          </div>
        ) : null}
      </div>

      {/* ── Articles ────────────────────────────────────────────────────── */}
      <div className="max-w-[1440px] mx-auto px-5 md:px-10">
        {articles.map((a, i) => (
          <article
            key={a.num}
            id={sectionId(a)}
            data-idx={i}
            ref={(el) => {
              articleRefs.current[i] = el;
            }}
            className="scroll-mt-[140px] md:scroll-mt-[156px] border-t border-ink/20 first:border-t-0 py-10 md:py-16 grid grid-cols-1 lg:grid-cols-12 gap-x-10"
          >
            <header className="lg:col-span-3 min-w-0">
              <p className="type-catalogue !text-[13px] text-ink/60">Article {a.num}</p>
              <h2 className="mt-2 font-bold tracking-[-0.03em] leading-[1.05] text-[32px] md:text-[44px] lg:text-[36px] xl:text-[40px] break-words">
                {a.title}
              </h2>
            </header>

            <div className="lg:col-span-9 min-w-0 mt-6 lg:mt-1">
              {a.intro.length > 0 ? (
                <div className="space-y-5 max-w-[66ch] text-[17px] md:text-[18px] leading-[1.7] text-ink/85">
                  {a.intro.map((p, k) => (
                    <p key={k}>{p}</p>
                  ))}
                </div>
              ) : null}

              {a.subsections.length > 0 ? (
                <ol className={`max-w-[66ch] ${a.intro.length > 0 ? "mt-10" : ""}`}>
                  {a.subsections.map((s) => (
                    <li key={s.num} className="border-t border-ink/15 first:border-t-0 first:pt-0 pt-7 pb-7 last:pb-0">
                      <h3 className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <span className="type-catalogue !text-[13px] text-ink/55">{s.num}</span>
                        <span className="text-[19px] md:text-[21px] font-semibold tracking-[-0.01em] leading-snug">
                          {s.title}
                        </span>
                      </h3>
                      <div className="mt-3 space-y-4 text-[17px] md:text-[18px] leading-[1.7] text-ink/85">
                        {s.body.map((p, k) => (
                          <p key={k}>{p}</p>
                        ))}
                      </div>
                    </li>
                  ))}
                </ol>
              ) : null}
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
