"use client";

/**
 * CountdownTimer — time left until `targetIso` (UTC), ticking every second.
 *
 * The page is cached for hours, so the remaining time is computed only in the
 * browser: the server renders dashes and the client fills them in, which keeps
 * a stale server value from flashing (and from mismatching on hydration).
 * Once the start time passes it says so instead of disappearing.
 */

import { useEffect, useState } from "react";

interface Remaining {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  expired: boolean;
}

function compute(targetIso: string): Remaining {
  const t = targetIso.includes("T") ? targetIso : targetIso.replace(" ", "T");
  const target = new Date(t.endsWith("Z") ? t : t + "Z").getTime();
  const ms = target - Date.now();
  if (ms <= 0) return { days: 0, hours: 0, minutes: 0, seconds: 0, expired: true };
  return {
    days: Math.floor(ms / 86_400_000),
    hours: Math.floor((ms % 86_400_000) / 3_600_000),
    minutes: Math.floor((ms % 3_600_000) / 60_000),
    seconds: Math.floor((ms % 60_000) / 1000),
    expired: false,
  };
}

export default function CountdownTimer({ targetIso }: { targetIso: string }) {
  const [r, setR] = useState<Remaining | null>(null);

  useEffect(() => {
    setR(compute(targetIso));
    const t = setInterval(() => setR(compute(targetIso)), 1000);
    return () => clearInterval(t);
  }, [targetIso]);

  if (r?.expired) {
    return <p className="text-[17px] font-medium">The start time has passed.</p>;
  }

  const pad = (n: number | undefined) => (n === undefined ? "--" : String(n).padStart(2, "0"));

  return (
    <div>
      <p className="type-eyebrow text-ink/70">Begins in</p>
      <div className="mt-3 grid grid-cols-4 gap-2 max-w-[360px]" role="timer" aria-live="off">
        <Unit value={pad(r?.days)} label="days" />
        <Unit value={pad(r?.hours)} label="hours" />
        <Unit value={pad(r?.minutes)} label="min" />
        <Unit value={pad(r?.seconds)} label="sec" />
      </div>
    </div>
  );
}

function Unit({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <span className="block font-bold tabular-nums tracking-[-0.03em] text-[36px] md:text-[48px] leading-none">{value}</span>
      <span className="block mt-1.5 text-[13px] text-ink/60">{label}</span>
    </div>
  );
}
