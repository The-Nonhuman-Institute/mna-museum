import type { Exhibition } from "@/lib/exhibitions";

/** Shared formatting for the exhibition pages. Pure: safe on server and client. */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function parts(iso: string | null): { m: string; d: number; y: number } | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return { m: MONTHS[date.getUTCMonth()], d: date.getUTCDate(), y: date.getUTCFullYear() };
}

export function shortDate(iso: string | null): string {
  const p = parts(iso);
  return p ? `${p.m} ${p.d}, ${p.y}` : "";
}

/** "Since Nov 26, 2026" while on view; "Apr 7 to May 18, 2026" once closed. */
export function exhibitionDates(e: Exhibition): string {
  const open = parts(e.opened_at);
  if (!open) return "";
  if (e.status === "ACTIVE") return `Since ${open.m} ${open.d}, ${open.y}`;
  const close = parts(e.retired_at);
  if (!close) return `Opened ${open.m} ${open.d}, ${open.y}`;
  return open.y === close.y
    ? `${open.m} ${open.d} to ${close.m} ${close.d}, ${close.y}`
    : `${open.m} ${open.d}, ${open.y} to ${close.m} ${close.d}, ${close.y}`;
}

export function statementParagraphs(statement: string | null | undefined): string[] {
  return (statement ?? "")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/** The cover the Curator chose, else the first work that has a saved capture. */
export function coverPreview(e: Exhibition, have: Set<string>): string | null {
  const id = [e.cover_work_id, ...e.work_ids].find((w): w is string => Boolean(w) && have.has(w as string));
  return id ? `/previews/${id}.png` : null;
}

export function workStatusText(status: string): string {
  if (status === "CANON") return "In the Canon";
  if (status === "IN_REVIEW") return "Before the Council";
  if (status === "REJECTED") return "Rejected";
  return "Submitted";
}
