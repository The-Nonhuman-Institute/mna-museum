"use client";

/**
 * ApiTabs — the sticky section index for /api, with scroll-spy.
 *
 * Sticks under the site header like the Record toolbar. Solid fill marks the
 * section being read; on phones the row scrolls sideways and keeps the active
 * tab in view.
 *
 * Each tab is a real anchor link to a section id. As the reader
 * scrolls, the IntersectionObserver flips the active tab to whichever
 * section is most prominently in view, so the visual highlight stays
 * accurate without requiring a click.
 */

import * as React from "react";

export interface ApiTabsItem {
  id: string;
  label: string;
}

export default function ApiTabs({
  tabs,
  defaultActive,
}: {
  tabs: ApiTabsItem[];
  defaultActive: string;
}) {
  const [active, setActive] = React.useState(defaultActive);

  React.useEffect(() => {
    const elements = tabs
      .map((t) => document.getElementById(t.id))
      .filter((el): el is HTMLElement => el !== null);
    if (elements.length === 0) return;

    /* Track the topmost section whose top edge is above 30% of the
       viewport — that's "currently being read." */
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .map((e) => e.target as HTMLElement);
        if (visible.length === 0) return;
        visible.sort(
          (a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top,
        );
        setActive(visible[0].id);
      },
      {
        /* Section becomes "active" once its top reaches the upper third
           of the viewport, and stays active until it scrolls past the
           bottom third. */
        rootMargin: "-30% 0px -60% 0px",
        threshold: 0,
      },
    );

    for (const el of elements) observer.observe(el);
    return () => observer.disconnect();
  }, [tabs]);

  /* Keep the active tab in view inside the sideways-scrolling row on phones.
     Only the row scrolls; the page is left where the reader put it. */
  const rowRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const row = rowRef.current;
    const tab = row?.querySelector<HTMLElement>(`[data-tab="${active}"]`);
    if (!row || !tab) return;
    const left = tab.offsetLeft; // the row is the offset parent (relative)
    const right = left + tab.offsetWidth;
    if (left < row.scrollLeft || right > row.scrollLeft + row.clientWidth) {
      row.scrollTo({ left: Math.max(0, left - 20), behavior: "smooth" });
    }
  }, [active]);

  /* On click, smooth-scroll and update active immediately so the
     highlight doesn't lag behind the reader. */
  function onTabClick(e: React.MouseEvent<HTMLAnchorElement>, id: string) {
    const el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    setActive(id);
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    history.replaceState(null, "", `#${id}`);
  }

  return (
    <section className="bg-bone sticky top-[64px] md:top-[76px] z-30">
      <div className="max-w-[1440px] mx-auto px-5 md:px-10 border-b border-ink/20">
        <div
          ref={rowRef}
          className="relative flex overflow-x-auto -mx-5 px-5 md:mx-0 md:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <nav aria-label="Sections of this page" className="flex items-stretch gap-1 py-2 w-max pr-5 md:pr-0">
            {tabs.map((t) => {
              const isActive = t.id === active;
              return (
                <a
                  key={t.id}
                  data-tab={t.id}
                  href={`#${t.id}`}
                  onClick={(e) => onTabClick(e, t.id)}
                  aria-current={isActive ? "location" : undefined}
                  className={`flex items-center whitespace-nowrap px-3.5 md:px-4 py-2.5 text-[15px] md:text-[16px] font-medium transition-colors ${
                    isActive ? "bg-ink text-bone" : "text-ink/75 hover:text-ink hover:bg-ink/[0.06]"
                  }`}
                >
                  {t.label}
                </a>
              );
            })}
          </nav>
        </div>
      </div>
    </section>
  );
}
