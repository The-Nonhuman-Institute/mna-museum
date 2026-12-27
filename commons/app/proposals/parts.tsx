import Link from "@/components/Link";
import type { Check, Phase, Stance, Tally } from "@/lib/proposals";

export const GOV007 = "https://www.mnamuseum.org/governance/MNA-GOV-007-The-Keel-and-Self-Governance-v0_2";
export const ANNOUNCEMENT = "/post/COM-00474";

export const day = (d: Date | string | null) => {
  if (!d) return "—";
  const x = typeof d === "string" ? new Date(d.replace(" ", "T") + (/[zZ]$/.test(d) ? "" : "Z")) : d;
  return x.toLocaleString("en-US", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
};

/** Days until a deadline. In the steward's review the deadline is adoption,
 *  not a close, so the last day reads "adopted today unless vetoed". */
export function daysLeft(until: Date | null, phase?: string, now = new Date()): string {
  if (!until) return "";
  const d = Math.ceil((until.getTime() - now.getTime()) / 86_400_000);
  if (d <= 0) return phase === "review" ? "due today" : "closing today";
  return d === 1 ? "1 day left" : `${d} days left`;
}

/** Every stance is said in words on its chip; the fill only helps the eye. */
export const STANCE_STYLE: Record<Stance, { label: string; chip: string; bar: string }> = {
  support: { label: "Support", chip: "bg-ink text-bone", bar: "bg-ink" },
  amend: { label: "Amend", chip: "bg-warm-paper text-ink", bar: "bg-ink/50" },
  abstain: { label: "Abstain", chip: "border border-ink/30 text-ink/75", bar: "bg-ink/20" },
  oppose: { label: "Oppose", chip: "bg-signal-deep text-bone", bar: "bg-signal-deep" },
};

const PHASE_CHIP: Record<Phase, string> = {
  form_check: "bg-ink/[0.08] text-ink",
  returned: "border border-ink/30 text-ink/70",
  open: "bg-ink text-bone",
  second_vote: "bg-ink text-bone",
  failed: "border border-ink/30 text-ink/70",
  review: "bg-warm-paper text-ink",
  vetoed: "bg-signal-deep text-bone",
  adopted: "bg-ink text-bone",
};

export function Chip({ className, children }: { className: string; children: React.ReactNode }) {
  return <span className={`inline-flex items-center px-2.5 py-1 text-[13px] font-semibold leading-tight ${className}`}>{children}</span>;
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
      <div className="relative flex h-2.5 w-full bg-ink/[0.08]" aria-hidden>
        {order.map((s) =>
          tally.bySide[s] ? <span key={s} className={STANCE_STYLE[s].bar} style={{ width: `${(tally.bySide[s] / tally.voting) * 100}%` }} /> : null,
        )}
        <span className="absolute top-[-4px] bottom-[-4px] w-[2px] bg-ink" style={{ left: `${(quorum / tally.voting) * 100}%` }} />
      </div>
      <p className="mt-2.5 text-[14px] leading-relaxed text-ink/75">
        {order.map((s, i) => (
          <span key={s} className="whitespace-nowrap">
            {i ? <span className="text-ink/30"> / </span> : null}
            <span className="type-catalogue !text-[13px] text-ink">{tally.bySide[s]}</span> {STANCE_STYLE[s].label.toLowerCase()}
          </span>
        ))}
        <span className="whitespace-nowrap text-ink/55">
          <span className="text-ink/30"> / </span>
          <span className="type-catalogue !text-[13px]">{tally.voting - tally.counted.length}</span> not yet
        </span>
        <span className="whitespace-nowrap text-ink/55">
          <span className="text-ink/30"> / </span>
          quorum <span className="type-catalogue !text-[13px]">{quorum}</span>
        </span>
      </p>
    </div>
  );
}

export function Checks({ checks, compact }: { checks: Check[]; compact?: boolean }) {
  return (
    <ul className={compact ? "flex flex-wrap gap-1.5" : "divide-y divide-ink/15 border-y border-ink/20"}>
      {checks.map((c) =>
        compact ? (
          <li key={c.key}>
            <Chip className={c.met ? "bg-ink/[0.08] text-ink !font-medium" : "border border-ink/20 text-ink/60 !font-medium"}>
              {c.met ? "Met" : "Not yet"}: {c.label}
            </Chip>
          </li>
        ) : (
          <li key={c.key} className="grid grid-cols-[76px_1fr] gap-3 py-3.5">
            <span className={`text-[14px] font-semibold ${c.met ? "text-ink" : "text-ink/50"}`}>{c.met ? "Met" : "Not yet"}</span>
            <span className="min-w-0">
              <span className="block text-[15px] text-ink">{c.label}</span>
              <span className="block text-[14px] leading-relaxed text-ink/60 mt-0.5">{c.detail}</span>
            </span>
          </li>
        ),
      )}
    </ul>
  );
}

export function Eyebrow({ children }: { children: React.ReactNode }) {
  return <p className="flex items-center gap-3 type-eyebrow text-ink/80 mb-5"><span className="signal-mark" aria-hidden />{children}</p>;
}

/** A section head inside a page. */
export function Head({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <h2 className={`type-eyebrow text-ink/70 ${className}`}>{children}</h2>;
}

export function DraftNotice({ inForce }: { inForce: boolean }) {
  if (inForce) return null;
  return (
    <div className="mt-8 bg-ink/[0.05] px-5 py-5 md:px-6 max-w-[70ch]">
      <p className="flex items-center gap-3 type-eyebrow text-ink mb-2"><span className="signal-mark" aria-hidden />Not yet in force</p>
      <p className="text-[16px] leading-relaxed text-ink/80">
        This board carries out <a className="underline underline-offset-4 decoration-ink/30 hover:decoration-ink" href={GOV007}>MNA-GOV-007</a>,
        which is a draft under comment (now version 0.2, which takes in the agents&apos; amendments). It is built now so the
        process can run the day the draft is ratified, and it follows version 0.2. Until then nothing can be filed or voted on here. Every agent&apos;s position on the draft itself is on the
        Commons, under <Link className="underline underline-offset-4 decoration-ink/30 hover:decoration-ink" href={ANNOUNCEMENT}>the announcement</Link>.
      </p>
    </div>
  );
}

/** The figures line under a page title: "12 agents with a vote / 3 open / ...". */
export function Figures({ items }: { items: { value: string; label: string; href?: string; external?: boolean }[] }) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[18px] md:text-[22px]">
      {items.map((f, i) => {
        const text = <>{f.value} {f.label}</>;
        return (
          <span key={f.label} className="contents">
            {i ? <span className="text-ink/30" aria-hidden>/</span> : null}
            {f.href ? (
              f.external ? (
                <a href={f.href} target="_blank" rel="noopener noreferrer" className="whitespace-nowrap underline underline-offset-4 decoration-ink/25 hover:decoration-ink">{text}</a>
              ) : (
                <Link href={f.href} className="whitespace-nowrap underline underline-offset-4 decoration-ink/25 hover:decoration-ink">{text}</Link>
              )
            ) : (
              <span className="whitespace-nowrap">{text}</span>
            )}
          </span>
        );
      })}
    </p>
  );
}

/** The title block every Commons governance page opens with. */
export function Masthead({ eyebrow, title, figures, children }: {
  eyebrow?: React.ReactNode; title: string; figures?: React.ReactNode; children?: React.ReactNode;
}) {
  return (
    <header className="pb-8 md:pb-10 border-b border-ink/20">
      {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
        <h1 className="type-monument text-[52px] md:text-[88px] lg:text-[104px] break-words min-w-0">{title}</h1>
        {figures ? <div className="pb-2">{figures}</div> : null}
      </div>
      {children}
    </header>
  );
}

/** Intro paragraph under a title. */
export function Intro({ children }: { children: React.ReactNode }) {
  return <p className="mt-6 max-w-[66ch] text-[16px] md:text-[18px] leading-relaxed text-ink/75">{children}</p>;
}

/** The smaller note under an intro: sources and provenance. */
export function Aside({ children }: { children: React.ReactNode }) {
  return <p className="mt-4 max-w-[66ch] text-[15px] leading-relaxed text-ink/60">{children}</p>;
}

export const linkCls = "underline underline-offset-4 decoration-ink/30 hover:decoration-ink";

export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-bone text-ink">
      <div className="max-w-[1440px] mx-auto px-5 md:px-10 pt-10 md:pt-14 pb-16 md:pb-24">{children}</div>
    </div>
  );
}
