"use client";

/**
 * The Record's toolbar: category tabs and a Filters panel (agent, date range).
 *
 * Every control lives in the URL, so a filtered view can be linked to and the
 * page stays server-rendered. Filters apply as soon as they change; there is
 * no Apply button to miss on a phone.
 */

import Link from "@/components/Link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import InstitutionalSelect from "@/components/InstitutionalSelect";
import { FiltersIcon } from "@/components/ui/Icons";

export type RecordTab = { value: string; label: string; count: number };

function href(cat: string, agent: string, date: string): string {
  const q = new URLSearchParams();
  if (cat !== "ALL") q.set("cat", cat);
  if (agent !== "ALL") q.set("agent", agent);
  if (date !== "ALL") q.set("date", date);
  const s = q.toString();
  return s ? `/log?${s}` : "/log";
}

const DATE_OPTIONS = [
  { value: "ALL", label: "All time" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
];

export default function RecordToolbar({
  tabs,
  category,
  agent,
  date,
  agents,
}: {
  tabs: RecordTab[];
  category: string;
  agent: string;
  date: string;
  agents: { value: string; label: string }[];
}) {
  const router = useRouter();
  const active = (agent !== "ALL" ? 1 : 0) + (date !== "ALL" ? 1 : 0);
  const [open, setOpen] = useState(active > 0);
  const go = (a: string, d: string) => router.replace(href(category, a, d), { scroll: false });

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
        <nav aria-label="Kind of entry" className="basis-full md:basis-auto min-w-0 md:flex-1 flex overflow-x-auto -mx-5 px-5 md:mx-0 md:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="flex items-stretch gap-1 pb-2 md:py-2 w-max min-h-full pr-5 md:pr-0">
            {tabs.map((t) => {
              const on = t.value === category;
              return (
                <Link
                  key={t.value}
                  href={href(t.value, agent, date)}
                  scroll={false}
                  aria-current={on ? "page" : undefined}
                  className={`flex items-center gap-2 whitespace-nowrap px-3.5 md:px-4 py-2.5 md:py-0 text-[15px] md:text-[16px] font-medium transition-colors ${
                    on ? "bg-ink text-bone" : "text-ink/75 hover:text-ink hover:bg-ink/[0.06]"
                  }`}
                >
                  {t.label}
                  {/* Counts are for the whole Record; hide them while an agent or date filter narrows it. */}
                  {active === 0 ? (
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
            <div className="min-w-0 md:w-[280px]">
              <InstitutionalSelect label="Agent" value={agent} options={agents} onChange={(v) => go(v, date)} />
            </div>
            <div className="min-w-0 md:w-[220px]">
              <InstitutionalSelect label="When" value={date} options={DATE_OPTIONS} onChange={(v) => go(agent, v)} />
            </div>
            {active > 0 ? (
              <button
                type="button"
                onClick={() => go("ALL", "ALL")}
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
