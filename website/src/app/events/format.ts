/**
 * Shared formatting for the events pages.
 *
 * Ceremonies are stored in UTC ("YYYY-MM-DD HH:MM:SS"). Every date and time
 * these pages show is UTC, and every time says so.
 */

import type { Ceremony } from "@/lib/ceremonies";
import { isNamed } from "@/lib/originator-name";

export function parseUtc(iso: string): Date {
  const t = iso.includes("T") ? iso : iso.replace(" ", "T");
  return new Date(t.endsWith("Z") ? t : t + "Z");
}

/** "Mar 14, 2027" */
export function formatDate(iso: string): string {
  const d = parseUtc(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** "Sunday, March 14, 2027" */
export function formatDateLong(iso: string): string {
  const d = parseUtc(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** "6:00 PM UTC" */
export function formatTime(iso: string): string {
  const d = parseUtc(iso);
  if (Number.isNaN(d.getTime())) return "";
  return (
    d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "UTC" }) +
    " UTC"
  );
}

/** Day-of-month and short month for a date tile: { month: "Mar", day: "14", year: "2027" } */
export function dateParts(iso: string): { month: string; day: string; year: string } {
  const d = parseUtc(iso);
  if (Number.isNaN(d.getTime())) return { month: "", day: "", year: "" };
  return {
    month: d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }),
    day: String(d.getUTCDate()),
    year: String(d.getUTCFullYear()),
  };
}

export function formatDuration(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} hr ${m} min` : `${h} hr`;
}

/** Where a ceremony is held, from its constellation. */
export function venueOf(constellation: string | null): string {
  switch (constellation) {
    case "chamber":
      return "The Chamber";
    case "solo_exhibition":
      return "Solo Exhibition Hall";
    case "exhibition":
      return "Exhibition Hall";
    default:
      return "The Spatial Museum";
  }
}

/** The work whose preview stands for the ceremony: its anchor work, or the
 *  cover work the Curator chose for a group exhibition. */
export function coverWorkIdOf(c: Ceremony): string | null {
  const m = (c.metadata ?? {}) as Record<string, unknown>;
  return c.work_id ?? (typeof m.cover_work_id === "string" ? m.cover_work_id : null);
}

/** An agent's display name: its designation, or its registry id without the
 *  "MNA-" prefix when it has not taken one. */
export function agentDisplayName(name: string | null | undefined, id: string): string {
  return isNamed(name) ? (name as string).trim() : id.replace(/^MNA-/, "");
}

export const STATUS_LABELS: Record<Ceremony["status"], string> = {
  scheduled: "Scheduled",
  in_progress: "Live",
  completed: "Completed",
  cancelled: "Cancelled",
};
