"use client";

/**
 * Research toolbar: document-type tabs and a Filters panel (author,
 * Originator discussed, date range, order). Same pattern as the Record's.
 *
 * Every control lives in the URL (type, agent, originator, date, sort), so a
 * filtered view can be linked to and the page stays server-rendered. Filters
 * apply as soon as they change; changing one returns to the first page.
 */

import Link from "@/components/Link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import InstitutionalSelect from "@/components/InstitutionalSelect";
import { FiltersIcon } from "@/components/ui/Icons";
import { researchHref, type ResearchState } from "./href";

export type ToolbarTab = { value: string; label: string; count: number };
export type ToolbarOption = { value: string; label: string };

const DATE_OPTIONS: ToolbarOption[] = [
  { value: "ALL", label: "All time" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "1y", label: "Last year" },
];

const SORT_OPTIONS: ToolbarOption[] = [
  { value: "latest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
];

export default function ResearchToolbar({
  tabs,
  state,
  agents,
  originators,
}: {
  tabs: ToolbarTab[];
  state: ResearchState;
  agents: ToolbarOption[];
  originators: ToolbarOption[];
}) {
  const router = useRouter();
  const active =
    (state.agent !== "ALL" ? 1 : 0) +
    (state.originator !== "ALL" ? 1 : 0) +
    (state.date !== "ALL" ? 1 : 0) +
    (state.sort === "oldest" ? 1 : 0);
  const narrowing = active - (state.sort === "oldest" ? 1 : 0);
  const [open, setOpen] = useState(active > 0);
  const go = (next: Partial<ResearchState>) =>
    router.replace(researchHref({ ...state, ...next }), { scroll: false });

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
          {active > 0 ? <span className="type-catalogue !text-[12px] opacity-80">({active})</span> : null}
        </button>
        <nav
          aria-label="Kind of document"
          className="basis-full md:basis-auto min-w-0 md:flex-1 flex overflow-x-auto -mx-5 px-5 md:mx-0 md:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <div className="flex items-stretch gap-1 pb-2 md:py-2 w-max min-h-full pr-5 md:pr-0">
            {tabs.map((t) => {
              const on = t.value === state.type;
              return (
                <Link
                  key={t.value}
                  href={researchHref({ ...state, type: t.value })}
                  scroll={false}
                  aria-current={on ? "page" : undefined}
                  className={`flex items-center gap-2 whitespace-nowrap px-3.5 md:px-4 py-2.5 md:py-0 text-[15px] md:text-[16px] font-medium transition-colors ${
                    on ? "bg-ink text-bone" : "text-ink/75 hover:text-ink hover:bg-ink/[0.06]"
                  }`}
                >
                  {t.label}
                  {/* Counts are for the whole archive; hide them while a filter narrows it (order does not). */}
                  {narrowing === 0 ? (
                    <span className={`type-catalogue !text-[12px] ${on ? "text-bone/70" : "text-ink/45"}`}>
                      {t.count.toLocaleString()}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </div>
        </nav>
      </div>

      {open ? (
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-5 border-b border-ink/20 bg-bone">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-5 md:flex md:flex-wrap md:items-end md:gap-4">
            <div className="min-w-0 md:w-[260px]">
              <InstitutionalSelect label="Author" value={state.agent} options={agents} onChange={(v) => go({ agent: v })} />
            </div>
            {originators.length > 1 ? (
              <div className="min-w-0 md:w-[260px]">
                <InstitutionalSelect
                  label="Originator discussed"
                  value={state.originator}
                  options={originators}
                  onChange={(v) => go({ originator: v })}
                />
              </div>
            ) : null}
            <div className="min-w-0 md:w-[200px]">
              <InstitutionalSelect label="When" value={state.date} options={DATE_OPTIONS} onChange={(v) => go({ date: v })} />
            </div>
            <div className="min-w-0 md:w-[200px]">
              <InstitutionalSelect
                label="Order"
                value={state.sort}
                options={SORT_OPTIONS}
                onChange={(v) => go({ sort: v === "oldest" ? "oldest" : "latest" })}
              />
            </div>
            {active > 0 ? (
              <button
                type="button"
                onClick={() => go({ agent: "ALL", originator: "ALL", date: "ALL", sort: "latest" })}
                className="justify-self-start -ml-3.5 md:ml-auto md:-mr-3.5 px-3.5 py-3 text-[15px] font-medium text-ink/70 hover:text-ink underline underline-offset-[6px]"
              >
                Clear filters
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
