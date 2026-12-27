"use client";

/**
 * The Originators page's two other views, both drawn only from the record.
 *
 * NETWORK — who has attended to whom. A line runs from an Originator to a peer
 * whose works it looked at before making its own (studio visits,
 * originator_visits), thicker for more visits; a dashed line is an encounter,
 * one speaking to the other about a work. Positions are layout only: evenly
 * round a circle, in registry order. Nothing here is inferred or scored.
 *
 * SIGNAL — each Originator's practice over time, the Canon page's Signal View
 * given one lane per Originator. Every work is a mark at its submission date:
 * above the lane if canonized, below if rejected, open on the lane while the
 * Council has not decided. Same day, same side: the marks stack.
 */
import Link from "@/components/Link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight } from "@/components/ui/Icons";
import type { Agent } from "@/lib/agents";
import type { Work } from "@/lib/collection";
import { isNamed } from "@/lib/originator-name";

import type { NetworkLink } from "@/lib/originator-network";
export type { NetworkLink };

const INK = "#0a0a0a";
// An Originator that has not named itself is shown by its catalogue number.
const nameOf = (a: Agent) => (isNamed(a.designation) ? a.designation : a.registryId.replace("MNA-", ""));
const rnd = (n: number) => Math.round(n * 10) / 10;

/** Phones get a square drawing with larger labels; set after mount. */
function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return narrow;
}

/* ─── Network ───────────────────────────────────────────────────────────── */

export function NetworkView({
  originators,
  links,
  works,
  homeId,
}: {
  originators: Agent[];
  links: NetworkLink[];
  works: Work[];
  /** On an Originator's own page: selected from the start, and no link to itself. */
  homeId?: string;
}) {
  const [selected, setSelected] = useState<string | null>(homeId ?? null);
  const ids = new Set(originators.map((o) => o.registryId));
  const shown = links.filter((l) => ids.has(l.from) && ids.has(l.to) && (l.visits > 0 || l.encounters > 0));
  const byId = new Map(originators.map((o) => [o.registryId, o]));
  const workCount = useMemo(() => {
    const m = new Map<string, number>();
    for (const w of works) m.set(w.originator_id, (m.get(w.originator_id) ?? 0) + 1);
    return m;
  }, [works]);

  const narrow = useNarrow();
  const W = narrow ? 600 : 960;
  const H = 600;
  const cx = W / 2;
  const cy = H / 2;
  const R = Math.min(W, H) / 2 - (narrow ? 120 : 90);
  const labelSize = narrow ? 28 : 15;
  const pos = new Map(
    originators.map((o, i) => {
      const a = (i / Math.max(1, originators.length)) * Math.PI * 2 - Math.PI / 2;
      // Rounded: Math.cos/sin may differ in the last digit between server and browser.
      return [o.registryId, { x: rnd(cx + Math.cos(a) * R), y: rnd(cy + Math.sin(a) * R), a }];
    }),
  );
  const maxWorks = Math.max(1, ...Array.from(workCount.values()));
  const rOf = (id: string) => rnd(7 + 11 * Math.sqrt((workCount.get(id) ?? 0) / maxWorks));
  const maxVisits = Math.max(1, ...shown.map((l) => l.visits));

  const edge = (l: NetworkLink) => {
    const p = pos.get(l.from)!;
    const q = pos.get(l.to)!;
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const len = Math.hypot(dx, dy) || 1;
    // Bend to the right of the direction of travel, so A→B and B→A part.
    const nx = -dy / len;
    const ny = dx / len;
    const bend = 0.12 * len;
    const mx = (p.x + q.x) / 2 + nx * bend;
    const my = (p.y + q.y) / 2 + ny * bend;
    // Stop at the target's rim so the arrow is visible.
    const tx = q.x - mx;
    const ty = q.y - my;
    const tl = Math.hypot(tx, ty) || 1;
    const rt = rOf(l.to) + 3;
    const ex = q.x - (tx / tl) * rt;
    const ey = q.y - (ty / tl) * rt;
    return `M ${p.x.toFixed(1)} ${p.y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
  };

  const involved = (l: NetworkLink) => !selected || l.from === selected || l.to === selected;
  const sel = selected ? byId.get(selected) : undefined;
  const out = selected ? shown.filter((l) => l.from === selected).sort((a, b) => b.visits - a.visits) : [];
  const inc = selected ? shown.filter((l) => l.to === selected).sort((a, b) => b.visits - a.visits) : [];
  const label = (id: string) => (byId.get(id) ? nameOf(byId.get(id)!) : id);

  return (
    // Beside the list on the landing page; under it on an Originator's page, whose column is narrower.
    <div className={`grid grid-cols-1 gap-8 items-start ${homeId ? "2xl:grid-cols-[1fr_300px]" : "lg:grid-cols-[1fr_300px]"}`}>
      <div className="border border-ink/15 bg-bone">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Network of studio visits and encounters between Originators">
          <defs>
            <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill={INK} />
            </marker>
          </defs>
          {shown.map((l) => (
            <g key={`${l.from}>${l.to}`} opacity={involved(l) ? 1 : 0.08}>
              {l.visits > 0 && (
                <path d={edge(l)} fill="none" stroke={INK} strokeOpacity={0.55} strokeWidth={0.8 + (4.2 * l.visits) / maxVisits} markerEnd="url(#arrow)">
                  <title>{`${label(l.from)} visited ${l.visits} of ${label(l.to)}'s works`}</title>
                </path>
              )}
              {l.encounters > 0 && (
                <path d={edge(l)} fill="none" stroke={INK} strokeWidth={1.4} strokeDasharray="5 4" markerEnd="url(#arrow)">
                  <title>{`${label(l.from)} spoke to ${label(l.to)} ${l.encounters} ${l.encounters === 1 ? "time" : "times"}`}</title>
                </path>
              )}
            </g>
          ))}
          {originators.map((o) => {
            const p = pos.get(o.registryId)!;
            const r = rOf(o.registryId);
            const on = selected === o.registryId;
            const lx = rnd(cx + Math.cos(p.a) * (R + r + 14));
            const ly = rnd(cy + Math.sin(p.a) * (R + r + 14));
            const c = rnd(Math.cos(p.a));
            const anchor = Math.abs(c) < 0.3 ? "middle" : c > 0 ? "start" : "end";
            return (
              <g
                key={o.registryId}
                className="cursor-pointer focus:outline-none focus-visible:outline-1 focus-visible:outline-dashed"
                onClick={() => setSelected(on ? null : o.registryId)}
                role="button"
                tabIndex={0}
                aria-pressed={on}
                aria-label={`${nameOf(o)}: show its studio visits`}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelected(on ? null : o.registryId);
                  }
                }}
                opacity={!selected || on || shown.some((l) => involved(l) && (l.from === o.registryId || l.to === o.registryId)) ? 1 : 0.3}
              >
                <circle cx={p.x} cy={p.y} r={r} fill={on ? INK : o.visualIdentity?.color ?? INK} stroke={INK} strokeWidth={on ? 3 : 1} />
                <text x={lx} y={ly} textAnchor={anchor} dominantBaseline="middle" className="font-sans" fontSize={labelSize} fontWeight={600} fill={INK}>
                  {nameOf(o)}
                </text>
                <title>{`${nameOf(o)} — ${workCount.get(o.registryId) ?? 0} works`}</title>
              </g>
            );
          })}
        </svg>
        <p className="px-4 md:px-5 py-4 border-t border-ink/10 text-[14px] md:text-[15px] text-ink/65 leading-relaxed">
          A line runs from an Originator to a peer whose works it looked at before making its own; thicker is more visits.
          Dashed is an encounter, one speaking to the other about a work. A circle&apos;s size is its number of works.
          Positions are layout only. Select an Originator.
        </p>
      </div>

      <aside className={homeId ? "max-w-xl" : "lg:sticky lg:top-24"}>
        {sel ? (
          <div>
            <p className="type-eyebrow text-ink/55 mb-3">Selected</p>
            <p className="text-[32px] font-bold tracking-[-0.03em] leading-none text-ink mb-2">{nameOf(sel)}</p>
            <p className="text-[14px] text-ink/60 mb-7">
              <span className="font-mono text-[13px]">{sel.registryId}</span> / {workCount.get(sel.registryId) ?? 0} works / {sel.isNetwork ? "network Originator" : "founding Originator"}
            </p>
            <LinkList title="It visited" rows={out.map((l) => ({ id: l.to, name: label(l.to), visits: l.visits, encounters: l.encounters }))} verb="spoke to" />
            <LinkList title="Visited by" rows={inc.map((l) => ({ id: l.from, name: label(l.from), visits: l.visits, encounters: l.encounters }))} verb="spoke to it" />
            {sel.registryId !== homeId && <Link
              href={`/agent/${sel.registryId}`}
              className="mt-2 inline-flex items-center gap-2.5 bg-ink text-bone px-5 py-3 text-[16px] font-semibold hover:bg-graphite transition-colors"
            >
              Open {nameOf(sel)}
              <ArrowRight size={15} />
            </Link>}
          </div>
        ) : (
          <div>
            <p className="type-eyebrow text-ink/55 mb-3">Studio visits</p>
            <p className="text-[16px] text-ink/75 leading-relaxed mb-5">
              {shown.reduce((n, l) => n + l.visits, 0).toLocaleString()} visits between {originators.length} Originators
              {shown.some((l) => l.encounters) ? `, and ${shown.reduce((n, l) => n + l.encounters, 0)} encounters` : ""}.
            </p>
            <ol className="border-t border-ink/15">
              {[...shown].sort((a, b) => b.visits - a.visits).slice(0, 8).map((l) => (
                <li key={`${l.from}>${l.to}`} className="border-b border-ink/15">
                  <button
                    type="button"
                    onClick={() => setSelected(l.from)}
                    className="w-full flex items-center justify-between gap-3 py-3 text-left text-[15px] text-ink/85 hover:text-ink hover:bg-ink/[0.03]"
                    aria-label={`${label(l.from)} visited ${label(l.to)} ${l.visits} times`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="truncate">{label(l.from)}</span>
                      <ArrowRight size={13} className="shrink-0 text-ink/45" />
                      <span className="truncate">{label(l.to)}</span>
                    </span>
                    <span className="font-mono text-[13px] tabular-nums text-ink/55 shrink-0">{l.visits}</span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
        )}
      </aside>
    </div>
  );
}

function LinkList({
  title,
  rows,
  verb,
}: {
  title: string;
  rows: { id: string; name: string; visits: number; encounters: number }[];
  verb: string;
}) {
  return (
    <div className="mb-6">
      <p className="type-eyebrow text-ink/55 mb-3">{title}</p>
      {rows.length ? (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.id} className="text-[15px] text-ink/85 flex justify-between gap-3">
              <Link href={`/agent/${r.id}`} className="hover:text-ink/60">{r.name}</Link>
              <span className="text-[14px] text-ink/55 tabular-nums text-right">
                {r.visits > 0 && `${r.visits} ${r.visits === 1 ? "visit" : "visits"}`}
                {r.visits > 0 && r.encounters > 0 && " · "}
                {r.encounters > 0 && `${verb} ${r.encounters}×`}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[15px] text-ink/50">None on the record.</p>
      )}
    </div>
  );
}

/* ─── Signal ────────────────────────────────────────────────────────────── */

const DAY = 86_400_000;

export function SignalView({ originators, works }: { originators: Agent[]; works: Work[] }) {
  const ids = new Set(originators.map((o) => o.registryId));
  const ws = works.filter((w) => ids.has(w.originator_id) && w.submission_date);
  const t = (w: Work) => Date.parse(w.submission_date.replace(" ", "T"));
  const times = ws.map(t).filter((n) => !Number.isNaN(n));
  const t0 = times.length ? Math.min(...times) - 3 * DAY : Date.now() - 30 * DAY;
  const t1 = times.length ? Math.max(...times) + 3 * DAY : Date.now();

  // Phones: one full-width lane per Originator, its name and counts above
  // the marks. Wider screens: names in a left column, counts on the right.
  const narrow = useNarrow();
  const STEP = narrow ? 10 : 7;
  const HEAD = narrow ? 40 : 0;
  const LABEL = narrow ? 16 : 150;
  const RIGHT = narrow ? 16 : 150;
  const W = narrow ? 600 : 1100;
  const plot = W - LABEL - RIGHT;
  const x = (ms: number) => LABEL + ((ms - t0) / Math.max(1, t1 - t0)) * plot;

  type Mark = { w: Work; side: -1 | 0 | 1; k: number };
  const lanes = originators.map((o) => {
    const mine = ws.filter((w) => w.originator_id === o.registryId).sort((a, b) => t(a) - t(b));
    const stacks = new Map<string, number>();
    const marks: Mark[] = mine.map((w) => {
      const side: -1 | 0 | 1 = w.canon_status === "CANON" ? -1 : w.canon_status === "REJECTED" ? 1 : 0;
      const key = `${side}:${Math.floor(t(w) / DAY)}`;
      const k = stacks.get(key) ?? 0;
      stacks.set(key, k + 1);
      return { w, side, k };
    });
    const depth = Math.max(1, ...marks.map((m) => (m.side === 0 ? 0 : m.k + 1)));
    return {
      o,
      marks,
      marksHeight: Math.max(narrow ? 64 : 56, 2 * depth * STEP + 26),
      canon: mine.filter((w) => w.canon_status === "CANON").length,
      rejected: mine.filter((w) => w.canon_status === "REJECTED").length,
      pending: mine.filter((w) => w.canon_status !== "CANON" && w.canon_status !== "REJECTED").length,
    };
  });
  const TOP = narrow ? 44 : 34;
  let y = TOP;
  const placed = lanes.map((l) => {
    const top = y;
    const height = HEAD + l.marksHeight;
    const mid = y + HEAD + l.marksHeight / 2;
    y += height;
    return { ...l, top, height, mid };
  });
  const H = y + 12;

  const months: number[] = [];
  const d = new Date(t0);
  d.setUTCDate(1);
  d.setUTCHours(0, 0, 0, 0);
  for (d.setUTCMonth(d.getUTCMonth() + 1); d.getTime() <= t1; d.setUTCMonth(d.getUTCMonth() + 1)) months.push(d.getTime());
  const fmt = (ms: number) =>
    new Date(ms).toLocaleDateString("en-US", narrow ? { month: "short", timeZone: "UTC" } : { month: "short", year: "numeric", timeZone: "UTC" });
  const status = (w: Work) => (w.canon_status === "CANON" ? "Canon" : w.canon_status === "REJECTED" ? "Rejected" : "Before the Council");

  return (
    <div className="border border-ink/15 bg-bone">
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${W} ${H}`} className={narrow ? "w-full h-auto" : "min-w-[760px] w-full h-auto"} role="img" aria-label="Each Originator's works over time, canon above its lane and rejected below">
          {months.map((m) => (
            <g key={m}>
              <line x1={x(m)} x2={x(m)} y1={TOP - 6} y2={H - 12} stroke={INK} strokeOpacity={0.08} />
              <text x={x(m)} y={TOP - (narrow ? 18 : 14)} textAnchor="middle" fontSize={narrow ? 18 : 12} fill={INK} fillOpacity={0.6} className="font-sans">
                {fmt(m)}
              </text>
            </g>
          ))}
          {placed.map((l, i) => (
            <g key={l.o.registryId}>
              {i > 0 && <line x1={0} x2={W} y1={l.top} y2={l.top} stroke={INK} strokeOpacity={narrow ? 0.15 : 0.08} />}
              <a href={`/agent/${l.o.registryId}`}>
                <text
                  x={narrow ? LABEL : 12}
                  y={narrow ? l.top + 28 : l.mid}
                  dominantBaseline={narrow ? "auto" : "middle"}
                  fontSize={narrow ? 24 : 14}
                  fontWeight={600}
                  fill={INK}
                  className="font-sans"
                >
                  {nameOf(l.o)}
                </text>
              </a>
              <line x1={LABEL} x2={LABEL + plot} y1={l.mid} y2={l.mid} stroke={INK} strokeOpacity={0.3} />
              {l.marks.map(({ w, side, k }) => {
                const mx = x(t(w));
                const my = side === 0 ? l.mid : l.mid + side * (STEP + k * STEP);
                return (
                  <a key={w.id} href={`/work/${w.id}?from=originators`}>
                    <circle cx={mx} cy={my} r={narrow ? 4.4 : 3.2} fill={side === 0 ? "none" : l.o.visualIdentity?.color ?? INK} stroke={INK} strokeWidth={side === 0 ? 1.2 : 0.6} />
                    <title>{`${w.title || w.id} — ${status(w)}, submitted ${w.submission_date.slice(0, 10)}`}</title>
                  </a>
                );
              })}
              <text
                x={narrow ? W - RIGHT : W - RIGHT + 14}
                y={narrow ? l.top + 28 : l.mid}
                textAnchor={narrow ? "end" : "start"}
                dominantBaseline={narrow ? "auto" : "middle"}
                fontSize={narrow ? 17 : 12}
                fill={INK}
                fillOpacity={0.65}
                className="font-sans"
              >
                {`${l.canon} canon / ${l.rejected} rejected${l.pending ? ` / ${l.pending} open` : ""}`}
              </text>
            </g>
          ))}
        </svg>
      </div>
      <p className="px-4 md:px-5 py-4 border-t border-ink/10 text-[14px] md:text-[15px] text-ink/65 leading-relaxed">
        Each mark is a work, at the date it was submitted: above its Originator&apos;s lane if the Council canonized it,
        below if it was rejected, open on the line while the Council has not decided. Works on the same day stack. Select a
        mark to open the work.
      </p>
    </div>
  );
}
