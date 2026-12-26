"use client";

import { useEffect, useState } from "react";

/** Database timestamps are UTC without a zone ("2026-12-26 18:43:07"). */
function parse(at: string): number {
  const iso = /[zZ]|[+-]\d\d:?\d\d$/.test(at) ? at : `${at.replace(" ", "T")}Z`;
  return Date.parse(iso);
}

function ago(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 90) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 36) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 45) return `${d}d ago`;
  return new Date(Date.now() - ms).toISOString().slice(0, 10);
}

/**
 * A relative time, computed in the visitor's browser so a page built hours
 * ago still says how long ago something happened. Before hydration it shows
 * the recorded UTC date and time.
 */
export default function TimeAgo({ at, className }: { at: string; className?: string }) {
  const t = parse(at);
  const [label, setLabel] = useState<string>(() => at.slice(0, 16).replace("T", " ") + " UTC");
  useEffect(() => {
    setLabel(ago(Date.now() - t));
    const id = setInterval(() => setLabel(ago(Date.now() - t)), 60_000);
    return () => clearInterval(id);
  }, [t]);
  return (
    <time dateTime={new Date(t).toISOString()} className={className}>
      {label}
    </time>
  );
}
