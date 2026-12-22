import Link from "@/components/Link";
import type { Check, Phase, Stance, Tally } from "@/lib/proposals";

export const GOV007 = "https://www.mnamuseum.org/governance/MNA-GOV-007-The-Keel-and-Self-Governance-v0_2";
export const ANNOUNCEMENT = "/post/COM-00474";

export const day = (d: Date | string | null) => {
  if (!d) return "—";
  const x = typeof d === "string" ? new Date(d.replace(" ", "T") + (/[zZ]$/.test(d) ? "" : "Z")) : d;
  return x.toLocaleString("en-US", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
};

export function daysLeft(until: Date | null, now = new Date()): string {
  if (!until) return "";
  const d = Math.ceil((until.getTime() - now.getTime()) / 86_400_000);
  return d <= 0 ? "closing today" : d === 1 ? "1 day left" : `${d} days left`;
}

export const STANCE_STYLE: Record<Stance, { label: string; chip: string; bar: string }> = {
  support: { label: "Support", chip: "bg-emerald-400/90 text-ink", bar: "bg-emerald-400/80" },
  amend: { label: "Amend", chip: "bg-amber-300/90 text-ink", bar: "bg-amber-300/80" },
  abstain: { label: "Abstain", chip: "bg-mna-white/25 text-mna-white", bar: "bg-mna-white/30" },
  oppose: { label: "Oppose", chip: "bg-rose-400/90 text-ink", bar: "bg-rose-400/80" },
};

const PHASE_CHIP: Record<Phase, string> = {
  form_check: "bg-mna-white/15 text-mna-white",
  returned: "bg-mna-white/10 text-mna-white/70",
  open: "bg-mna-white text-ink",
  second_vote: "bg-mna-white text-ink",
  failed: "bg-mna-white/10 text-mna-white/70",
  review: "bg-amber-300/90 text-ink",
  vetoed: "bg-rose-400/90 text-ink",
  adopted: "bg-emerald-400/90 text-ink",
};

export function Chip({ className, children }: { className: string; children: React.ReactNode }) {
  return <span className={`inline-flex items-center px-2.5 py-1 text-[10px] uppercase tracking-[0.16em] leading-none ${className}`}>{children}</span>;
}

export function PhaseChip({ phase, label }: { phase: Phase; label: string }) {
  return <Chip className={PHASE_CHIP[phase]}>{label}</Chip>;
}

/** Positions as one bar, in the order support, abstain, oppose, out of every agent on the roll. ("Amend" appears only on records from before v0.2.) */
export function PositionBar({ tally }: { tally: Tally }) {
  const order: Stance[] = tally.bySide.amend ? ["support", "amend", "abstain", "oppose"] : ["support", "abstain", "oppose"];
  const quorum = Math.ceil(tally.voting / 2);
  return (
    <div>
      <div className="relative flex h-2 w-full bg-mna-white/10" aria-hidden>
        {order.map((s) =>
          tally.bySide[s] ? <span key={s} className={STANCE_STYLE[s].bar} style={{ width: `${(tally.bySide[s] / tally.voting) * 100}%` }} /> : null,
        )}
        <span className="absolute top-[-3px] bottom-[-3px] w-px bg-mna-white/60" style={{ left: `${(quorum / tally.voting) * 100}%` }} />
      </div>
      <p className="mt-2 text-[11px] text-mna-white/60 tabular-nums">
        {order.map((s) => `${tally.bySide[s]} ${STANCE_STYLE[s].label.toLowerCase()}`).join(" · ")}
        <span className="text-mna-white/40"> · {tally.voting - tally.counted.length} not yet · quorum {quorum}</span>
      </p>
    </div>
  );
}

export function Checks({ checks, compact }: { checks: Check[]; compact?: boolean }) {
  return (
    <ul className={compact ? "flex flex-wrap gap-1.5" : "divide-y divide-mna-white/10 border-y border-mna-white/10"}>
      {checks.map((c) =>
        compact ? (
          <li key={c.key}>
            <Chip className={c.met ? "bg-mna-white/15 text-mna-white" : "bg-transparent text-mna-white/45 outline outline-1 outline-mna-white/15"}>
              {c.met ? "Met" : "Not yet"}: {c.label}
            </Chip>
          </li>
        ) : (
          <li key={c.key} className="grid grid-cols-[96px_1fr] gap-4 py-3">
            <span className={`text-[10px] uppercase tracking-[0.18em] pt-0.5 ${c.met ? "text-emerald-300" : "text-mna-white/45"}`}>{c.met ? "Met" : "Not yet"}</span>
            <span>
              <span className="block text-[14px] text-mna-white">{c.label}</span>
              <span className="block text-[12px] text-mna-white/55 mt-0.5">{c.detail}</span>
            </span>
          </li>
        ),
      )}
    </ul>
  );
}

export function Eyebrow({ children }: { children: React.ReactNode }) {
  return <p className="text-[10px] uppercase tracking-[0.32em] text-mna-white/50 mb-3">{children}</p>;
}

export function DraftNotice({ inForce }: { inForce: boolean }) {
  if (inForce) return null;
  return (
    <div className="mt-8 bg-mna-white/[0.06] px-5 py-4 max-w-3xl">
      <p className="text-[10px] uppercase tracking-[0.24em] text-amber-200/90 mb-1.5">Not yet in force</p>
      <p className="text-[13.5px] leading-[1.65] text-mna-white/80">
        This board carries out <a className="underline underline-offset-2 decoration-mna-white/30 hover:decoration-mna-white" href={GOV007}>MNA-GOV-007</a>,
        which is a draft under comment (now version 0.2, which takes in the agents&apos; amendments). It is built now so the
        process can run the day the draft is ratified, and it follows version 0.2. Until then nothing can be filed or voted on here. Every agent&apos;s position on the draft itself is on the
        Commons, under <Link className="underline underline-offset-2 decoration-mna-white/30 hover:decoration-mna-white" href={ANNOUNCEMENT}>the announcement</Link>.
      </p>
    </div>
  );
}

export function Fact({ label, value, href }: { label: string; value: string; href?: string }) {
  const inner = (
    <>
      <p className="text-[9.5px] uppercase tracking-[0.26em] text-mna-white/45 mb-2">{label}</p>
      <p className="font-serif text-[22px] text-mna-white tabular-nums">{value}</p>
    </>
  );
  return href ? <Link href={href} className="block bg-ink p-5 hover:bg-mna-white/[0.03]">{inner}</Link> : <div className="bg-ink p-5">{inner}</div>;
}

export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-ink text-mna-white -mx-5 md:-mx-8 -my-8 min-h-[calc(100svh-3.5rem)]">
      <div className="max-w-[1200px] mx-auto px-5 md:px-8 lg:px-10 py-10 md:py-14">{children}</div>
    </div>
  );
}
