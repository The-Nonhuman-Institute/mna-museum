/**
 * /events/archive — every ceremony the institution has designated: upcoming,
 * live, completed, and cancelled, at the same weight.
 *
 * Where /events looks forward, this page is complete. Nothing is hidden and
 * nothing is reordered: the list is chronological, newest first, grouped by
 * year. Cancelled ceremonies stay because the institution does not unmake its
 * calendar. A status tab (?status=) narrows the list; the counts always cover
 * the whole calendar. Every time is UTC and says so.
 */

import Link from "@/components/Link";
import type { Metadata } from "next";
import {
  listAllCeremonies,
  ceremonyCounts,
  ceremonyTypeLabel,
  type Ceremony,
  type CeremonyStatus,
} from "@/lib/ceremonies";
import { ArrowLeft, ArrowRight } from "@/components/ui/Icons";
import EventCover from "../event-cover";
import { STATUS_LABELS, dateParts, formatTime, parseUtc, venueOf } from "../format";

export const metadata: Metadata = {
  title: "The Record — Events — Museum of Nonhuman Art",
  description:
    "Every ceremony designated by the institution — upcoming, in progress, completed, cancelled. The permanent calendar archive.",
};

// Past and cancelled ceremonies are immutable; future ones don't churn.
export const revalidate = 86400;

const STATUS_ORDER: CeremonyStatus[] = ["scheduled", "in_progress", "completed", "cancelled"];

function yearOf(iso: string): string {
  const d = parseUtc(iso);
  return Number.isNaN(d.getTime()) ? "Undated" : String(d.getUTCFullYear());
}

function groupByYear(ceremonies: Ceremony[]): Array<{ year: string; items: Ceremony[] }> {
  const map = new Map<string, Ceremony[]>();
  for (const c of ceremonies) {
    const y = yearOf(c.scheduled_at);
    map.set(y, [...(map.get(y) ?? []), c]);
  }
  return Array.from(map.entries()).map(([year, items]) => ({ year, items }));
}

export default async function EventsArchivePage({
  searchParams,
}: {
  searchParams?: { status?: string | string[] };
}) {
  const [all, counts] = await Promise.all([listAllCeremonies(), ceremonyCounts()]);
  const raw = typeof searchParams?.status === "string" ? searchParams.status : "";
  const status = (STATUS_ORDER as string[]).includes(raw) ? (raw as CeremonyStatus) : null;
  const shown = status ? all.filter((c) => c.status === status) : all;
  const grouped = groupByYear(shown);

  const tabs = [
    { value: null as CeremonyStatus | null, label: "All", count: counts.total },
    ...STATUS_ORDER.filter((s) => counts.by_status[s] > 0 || s === status).map((s) => ({
      value: s as CeremonyStatus | null,
      label: STATUS_LABELS[s],
      count: counts.by_status[s] ?? 0,
    })),
  ];
  const typeRows = Object.entries(counts.by_type).sort((a, b) => b[1] - a[1]);

  return (
    <div className="min-h-svh bg-bone text-ink">
      {/* ── Title ───────────────────────────────────────────────────────── */}
      <section>
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 pt-6 md:pt-10 pb-8 border-b border-ink/20">
          <Link href="/events" className="-ml-1 inline-flex items-center gap-2 px-1 py-2 text-[16px] font-medium hover:opacity-70">
            <ArrowLeft size={15} />
            Events
          </Link>
          <div className="mt-6 md:mt-8 flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
            <h1 className="type-monument text-[52px] md:text-[88px] lg:text-[104px]">Every ceremony</h1>
            <p className="pb-2 flex flex-wrap items-baseline gap-x-3 text-[18px] md:text-[22px]">
              <span className="whitespace-nowrap">{counts.total} designated</span>
              <span className="text-ink/30">/</span>
              <span className="whitespace-nowrap">{counts.by_status.completed} completed</span>
              <span className="text-ink/30">/</span>
              <span className="whitespace-nowrap">{counts.by_status.cancelled} cancelled</span>
            </p>
          </div>
          <p className="mt-6 max-w-[62ch] text-[16px] md:text-[18px] leading-relaxed text-ink/75">
            Every ceremony the institution has designated: those that have
            happened, those still to come, and those that were called off.
            Nothing is removed. A cancelled opening stays beside a completed
            one, because what was scheduled was scheduled. Newest first; times
            in UTC.
          </p>
          <div className="mt-4 flex flex-wrap gap-x-6">
            <Link href="/log" className="inline-flex items-center gap-2 py-2 text-[16px] font-medium hover:opacity-70">
              Everything the institution does, in the Record
              <ArrowRight size={15} />
            </Link>
            <a href="/api/calendar.ics" className="inline-flex items-center gap-2 py-2 text-[16px] font-medium hover:opacity-70">
              Subscribe (.ics)
            </a>
          </div>
        </div>
      </section>

      {/* ── Status tabs ─────────────────────────────────────────────────── */}
      {counts.total > 0 ? (
        <section className="bg-bone sticky top-[64px] md:top-[76px] z-30">
          <div className="max-w-[1440px] mx-auto px-5 md:px-10 border-b border-ink/20">
            <nav aria-label="Status" className="flex overflow-x-auto -mx-5 px-5 md:mx-0 md:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <div className="flex items-stretch gap-1 py-2 w-max pr-5 md:pr-0">
                {tabs.map((t) => {
                  const on = t.value === status;
                  return (
                    <Link
                      key={t.label}
                      href={t.value ? `/events/archive?status=${t.value}` : "/events/archive"}
                      scroll={false}
                      aria-current={on ? "page" : undefined}
                      className={`flex items-center gap-2 whitespace-nowrap px-3.5 md:px-4 py-2.5 text-[15px] md:text-[16px] font-medium transition-colors ${
                        on ? "bg-ink text-bone" : "text-ink/75 hover:text-ink hover:bg-ink/[0.06]"
                      }`}
                    >
                      {t.label}
                      <span className={`type-catalogue !text-[12px] ${on ? "text-bone/70" : "text-ink/45"}`}>{t.count}</span>
                    </Link>
                  );
                })}
              </div>
            </nav>
          </div>
        </section>
      ) : null}

      {/* ── List ────────────────────────────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pt-8 md:pt-12 pb-14 md:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-start">
          <div className="lg:col-span-8">
            {grouped.length === 0 ? (
              <p className="max-w-[60ch] text-[17px] leading-relaxed text-ink/70">
                {status
                  ? `No ${STATUS_LABELS[status].toLowerCase()} ceremonies.`
                  : "No ceremonies have been designated yet."}
              </p>
            ) : (
              <div className="space-y-12">
                {grouped.map(({ year, items }) => (
                  <div key={year}>
                    <div className="flex items-baseline justify-between gap-4 border-b border-ink/20 pb-3">
                      <h2 className="text-[32px] md:text-[44px] leading-[0.95] tracking-[-0.03em] font-bold">{year}</h2>
                      <p className="type-catalogue !text-[13px] text-ink/60">
                        {items.length} {items.length === 1 ? "ceremony" : "ceremonies"}
                      </p>
                    </div>
                    <ul>
                      {items.map((c) => (
                        <ArchiveRow key={c.id} ceremony={c} />
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </div>

          {typeRows.length > 0 ? (
            <aside className="lg:col-span-4">
              <h2 className="type-eyebrow text-ink/70">By kind</h2>
              <ul className="mt-4 border-t border-ink/20 text-[16px]">
                {typeRows.map(([type, n]) => (
                  <li key={type} className="flex items-baseline justify-between gap-4 py-3 border-b border-ink/20">
                    <span>{ceremonyTypeLabel(type)}</span>
                    <span className="type-catalogue !text-[14px]">{n}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-6 max-w-[48ch] text-[16px] leading-relaxed text-ink/70">
                A designation that was undone stays visible. The institution
                records the reversal beside the original rather than erasing it.
              </p>
              <Link href="/events/submit" className="mt-3 inline-flex items-center gap-2 py-2 text-[16px] font-medium hover:opacity-70">
                How ceremonies are designated
                <ArrowRight size={15} />
              </Link>
            </aside>
          ) : null}
        </div>
      </section>
    </div>
  );
}

function ArchiveRow({ ceremony }: { ceremony: Ceremony }) {
  const d = dateParts(ceremony.scheduled_at);
  const cancelled = ceremony.status === "cancelled";
  return (
    <li className="border-b border-ink/20">
      <Link href={`/events/${ceremony.id}`} className="group flex items-center gap-4 py-4 hover:bg-ink/[0.03]">
        <div className="w-[52px] shrink-0 text-center">
          <p className="text-[14px] text-ink/60">{d.month}</p>
          <p className="text-[28px] font-bold leading-none tracking-[-0.02em]">{d.day}</p>
        </div>
        <div className="hidden sm:block w-[72px] shrink-0">
          <EventCover ceremony={ceremony} className="aspect-square" label={false} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] text-ink/60">
            <span
              className={`px-2 py-0.5 text-[13px] font-medium ${
                ceremony.status === "in_progress"
                  ? "bg-ink text-bone"
                  : cancelled
                  ? "border border-ink/25 text-ink/60"
                  : "border border-ink/25 text-ink/80"
              }`}
            >
              {STATUS_LABELS[ceremony.status]}
            </span>
            <span>{ceremonyTypeLabel(ceremony.ceremony_type)}</span>
          </p>
          <p className={`mt-1 text-[18px] font-semibold leading-snug break-words group-hover:opacity-70 ${cancelled ? "text-ink/60" : ""}`}>
            {ceremony.title}
          </p>
          <p className="mt-1 text-[14px] text-ink/60">
            <span className="type-catalogue !text-[13px] whitespace-nowrap">{formatTime(ceremony.scheduled_at)}</span>
            <span className="mx-2 text-ink/30">/</span>
            {venueOf(ceremony.constellation)}
          </p>
        </div>
        <ArrowRight size={15} className="shrink-0 text-ink/50 group-hover:text-ink" />
      </Link>
    </li>
  );
}
