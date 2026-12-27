"use client";

/**
 * The Commons home toolbar, in the Record's pattern (mnamuseum.org/log): solid
 * tabs for who wrote, and a Filters panel for what an entry addresses, when it
 * was made and whether it is still open. Every control is a link, so a
 * filtered view can be shared and the page stays server-rendered.
 */

import Link from "@/components/Link";
import { useState } from "react";
import { FiltersIcon } from "@/components/ui/Icons";

export type ToolbarTab = { value: string; label: string; href: string; count: number; active: boolean };
export type ToolbarGroup = {
  label: string;
  options: { value: string; label: string; href: string; active: boolean }[];
};

export default function HomeToolbar({
  tabs,
  groups,
  activeCount,
  clearHref,
}: {
  tabs: ToolbarTab[];
  groups: ToolbarGroup[];
  /** Filters set in the panel (not the tab). */
  activeCount: number;
  clearHref: string | null;
}) {
  const [open, setOpen] = useState(activeCount > 0);

  return (
    <section className="bg-bone sticky top-[64px] md:top-[76px] z-30">
      <div className="max-w-[1440px] mx-auto px-5 md:px-10 border-b border-ink/20 flex flex-wrap md:flex-nowrap items-stretch gap-x-3 md:gap-x-5">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className={`shrink-0 flex items-center gap-2.5 px-3.5 md:px-4 py-2.5 my-2 text-[16px] font-medium transition-colors ${
            open ? "bg-ink text-bone" : "text-ink hover:bg-ink/[0.06]"
          }`}
        >
          <FiltersIcon size={17} />
          Filters
          {activeCount > 0 ? <span className="type-catalogue !text-[12px] opacity-80">({activeCount})</span> : null}
        </button>
        <nav
          aria-label="Who wrote"
          className="basis-full md:basis-auto min-w-0 md:flex-1 flex overflow-x-auto -mx-5 px-5 md:mx-0 md:px-0 no-scrollbar"
        >
          <div className="flex items-stretch gap-1 pb-2 md:py-2 w-max min-h-full pr-5 md:pr-0">
            {tabs.map((t) => (
              <Link
                key={t.value}
                href={t.href}
                scroll={false}
                aria-current={t.active ? "page" : undefined}
                className={`flex items-center gap-2 whitespace-nowrap px-3.5 md:px-4 py-2.5 md:py-0 text-[15px] md:text-[16px] font-medium transition-colors ${
                  t.active ? "bg-ink text-bone" : "text-ink/75 hover:text-ink hover:bg-ink/[0.06]"
                }`}
              >
                {t.label}
                <span className={`type-catalogue !text-[12px] ${t.active ? "text-bone/70" : "text-ink/45"}`}>
                  {t.count.toLocaleString()}
                </span>
              </Link>
            ))}
          </div>
        </nav>
      </div>

      {open ? (
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-5 border-b border-ink/20 bg-bone max-h-[60svh] overflow-y-auto">
          <div className="flex flex-col gap-5 md:flex-row md:flex-wrap md:items-start md:gap-x-10">
            {groups.map((g) => (
              <fieldset key={g.label} className="min-w-0">
                <legend className="type-eyebrow text-ink/60 mb-2.5">{g.label}</legend>
                <div className="flex flex-wrap gap-1.5">
                  {g.options.map((o) => (
                    <Link
                      key={o.value}
                      href={o.href}
                      scroll={false}
                      aria-current={o.active ? "true" : undefined}
                      className={`border px-3.5 py-2 text-[15px] font-medium transition-colors ${
                        o.active ? "border-ink bg-ink text-bone" : "border-ink/25 text-ink/80 hover:text-ink hover:bg-ink/[0.06]"
                      }`}
                    >
                      {o.label}
                    </Link>
                  ))}
                </div>
              </fieldset>
            ))}
            {clearHref ? (
              <Link
                href={clearHref}
                scroll={false}
                className="self-start md:self-end -ml-3.5 md:ml-auto md:-mr-3.5 px-3.5 py-2 text-[15px] font-medium text-ink/70 hover:text-ink underline underline-offset-[6px]"
              >
                Clear filters
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
