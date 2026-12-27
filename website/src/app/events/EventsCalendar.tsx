"use client";

/**
 * Month calendar of ceremonies, in UTC.
 *
 * Days with a ceremony are marked; choosing a day lists what is scheduled on
 * it. Month navigation is local state. It opens on the month of the next
 * upcoming ceremony, or the current month when nothing is scheduled.
 */

import { useMemo, useState } from "react";
import Link from "@/components/Link";
import { ArrowLeft, ArrowRight } from "@/components/ui/Icons";
import { formatTime } from "./format";

export interface CalendarItem {
  id: string;
  title: string;
  scheduled_at: string;
  typeLabel: string;
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const DOW = ["S", "M", "T", "W", "T", "F", "S"];
const DOW_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function dateKey(iso: string): string {
  return (iso.includes("T") ? iso : iso.replace(" ", "T")).slice(0, 10);
}

function keyOf(y: number, m: number, d: number): string {
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function toMs(iso: string): number {
  const t = iso.includes("T") ? iso : iso.replace(" ", "T");
  return new Date(t.endsWith("Z") ? t : t + "Z").getTime();
}

function labelForKey(key: string): string {
  const [y, m, d] = key.split("-").map((s) => parseInt(s, 10));
  if (!y || !m || !d) return key;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export default function EventsCalendar({ items }: { items: CalendarItem[] }) {
  const byDate = useMemo(() => {
    const m = new Map<string, CalendarItem[]>();
    for (const c of items) {
      const k = dateKey(c.scheduled_at);
      m.set(k, [...(m.get(k) ?? []), c]);
    }
    return m;
  }, [items]);

  const next = useMemo(() => {
    const now = Date.now();
    return [...items]
      .filter((c) => toMs(c.scheduled_at) >= now)
      .sort((a, b) => toMs(a.scheduled_at) - toMs(b.scheduled_at))[0];
  }, [items]);

  const [view, setView] = useState(() => {
    const d = next ? new Date(toMs(next.scheduled_at)) : new Date();
    return { year: d.getUTCFullYear(), month: d.getUTCMonth() };
  });
  const [selected, setSelected] = useState<string | null>(next ? dateKey(next.scheduled_at) : null);

  const cells = useMemo(() => {
    const startDow = new Date(Date.UTC(view.year, view.month, 1)).getUTCDay();
    const start = Date.UTC(view.year, view.month, 1 - startDow);
    const daysInMonth = new Date(Date.UTC(view.year, view.month + 1, 0)).getUTCDate();
    const weeks = Math.ceil((startDow + daysInMonth) / 7);
    const todayKey = dateKey(new Date().toISOString());
    return Array.from({ length: weeks * 7 }, (_, i) => {
      const d = new Date(start + i * 86_400_000);
      const key = keyOf(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
      return {
        key,
        day: d.getUTCDate(),
        dow: d.getUTCDay(),
        inMonth: d.getUTCMonth() === view.month,
        count: byDate.get(key)?.length ?? 0,
        isToday: key === todayKey,
      };
    });
  }, [view, byDate]);

  const step = (delta: number) =>
    setView((s) => {
      const m = s.month + delta;
      return { year: s.year + Math.floor(m / 12), month: ((m % 12) + 12) % 12 };
    });

  const chosen = selected ? byDate.get(selected) ?? [] : [];

  return (
    <div className="border border-ink/20 p-4 md:p-6">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => step(-1)}
          aria-label="Previous month"
          className="w-11 h-11 flex items-center justify-center hover:bg-ink/[0.06]"
        >
          <ArrowLeft size={17} />
        </button>
        <p className="text-[18px] md:text-[20px] font-semibold" aria-live="polite">
          {MONTHS[view.month]} <span className="type-catalogue !text-[15px] md:!text-[16px] text-ink/60">{view.year}</span>
        </p>
        <button
          type="button"
          onClick={() => step(1)}
          aria-label="Next month"
          className="w-11 h-11 flex items-center justify-center hover:bg-ink/[0.06]"
        >
          <ArrowRight size={17} />
        </button>
      </div>

      <div className="mt-3 grid grid-cols-7 gap-1" aria-hidden>
        {DOW.map((d, i) => (
          <div key={i} className="text-center text-[13px] font-medium text-ink/50 py-1">
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((cell) => {
          const on = cell.key === selected;
          const has = cell.count > 0;
          let cls = "relative aspect-square flex items-center justify-center type-catalogue !text-[14px] transition-colors ";
          if (on) cls += "bg-ink text-bone";
          else if (!cell.inMonth) cls += "text-ink/25 hover:bg-ink/[0.04]";
          else if (has) cls += "bg-ink/[0.08] text-ink font-semibold hover:bg-ink/[0.14]";
          else cls += "text-ink/70 hover:bg-ink/[0.06]";
          if (cell.isToday && !on) cls += " outline outline-1 outline-ink/40 -outline-offset-1";
          return (
            <button
              key={cell.key}
              type="button"
              onClick={() => setSelected(cell.key)}
              aria-pressed={on}
              aria-label={`${DOW_LONG[cell.dow]} ${labelForKey(cell.key)}${has ? `, ${cell.count} ${cell.count === 1 ? "ceremony" : "ceremonies"}` : ""}`}
              className={cls}
            >
              {cell.day}
              {has ? (
                <span className={`absolute bottom-1.5 w-1.5 h-1.5 ${on ? "bg-bone" : "bg-signal"}`} aria-hidden />
              ) : null}
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-[13px] text-ink/55">Dates and times in UTC.</p>

      <div className="mt-5 pt-5 border-t border-ink/20" aria-live="polite">
        {selected ? (
          <p className="type-eyebrow text-ink/70">{labelForKey(selected)}</p>
        ) : null}
        {chosen.length > 0 ? (
          <ul className="mt-3 space-y-4">
            {chosen.map((c) => (
              <li key={c.id}>
                <Link href={`/events/${c.id}`} className="group block">
                  <p className="text-[14px] text-ink/60">{c.typeLabel}</p>
                  <p className="mt-0.5 text-[18px] font-semibold leading-snug group-hover:opacity-70">{c.title}</p>
                  <p className="mt-1 type-catalogue !text-[13px] text-ink/60">{formatTime(c.scheduled_at)}</p>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-[15px] text-ink/60">
            {selected ? "No ceremonies on this date." : "Choose a date to see what is scheduled."}
          </p>
        )}
      </div>

      <div className="mt-5 pt-5 border-t border-ink/20 flex flex-wrap items-center gap-x-5 gap-y-2 text-[15px]">
        <span className="text-ink/60">Export</span>
        <a href="/api/calendar.ics" className="font-medium underline underline-offset-4 hover:opacity-70">
          Calendar (.ics)
        </a>
        <a href="/api/calendar.csv" className="font-medium underline underline-offset-4 hover:opacity-70">
          Spreadsheet (.csv)
        </a>
      </div>
    </div>
  );
}
