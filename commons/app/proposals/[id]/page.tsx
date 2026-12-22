import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "@/components/Link";
import { agentIdentities } from "@/lib/commons-sky";
import {
  ACT_LABELS, GROUNDS, PHASE_LABELS, latestPositions, loadLedger, loadProposal, loadRoster, modelFamily, roleOf, stateOf,
  type Group, type Position,
} from "@/lib/proposals";
import { Checks, Chip, DraftNotice, Eyebrow, PhaseChip, PositionBar, STANCE_STYLE, Shell, day, daysLeft } from "../parts";

export const revalidate = 1800;
export async function generateStaticParams() { return []; }

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const d = await loadProposal(id).catch(() => null);
  return { title: d ? `${d.proposal.id}: ${d.proposal.title} — The Commons` : "Proposal — The Commons" };
}

export default async function ProposalPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await loadProposal(id);
  if (!d) notFound();
  const [roster, ledger] = await Promise.all([loadRoster(), loadLedger()]);
  const p = d.proposal;
  const now = new Date();
  const s = stateOf(p, d.positions, d.replies, roster, ledger, now, d.asks);
  const who = await agentIdentities([p.proposer_id, ...roster.agents.map((a) => a.id)]);
  const inForce = process.env.MNA_GOV007_IN_FORCE === "1";

  const current = latestPositions(d.positions, p.revision, s.vote);
  const currentIds = new Set(current.map((x) => x.id));
  const earlier = d.positions.filter((x) => !currentIds.has(x.id));
  const answered = new Map(d.replies.map((r) => [r.position_id, r]));
  const proposerFamily = modelFamily(p.model);
  const silent = roster.agents.filter((a) => a.votes && !current.some((x) => x.agent_id === a.id));
  const asked = new Set(d.asks.filter((x) => x.revision === p.revision && x.vote === s.vote && x.ok).map((x) => x.agent_id));
  const acts = ledger.filter((e) => e.proposal_id === p.id);
  const groups: Group[] = ["Makers", "Judges", "Institution"];

  const timeline: [string, string][] = [
    ["Filed", day(p.filed_at)],
    ["Form check", p.form_checked_at ? `${day(p.form_checked_at)}, ${Number(p.form_ok) ? "in form" : "returned"}` : `due ${day(new Date(new Date(p.filed_at.replace(" ", "T") + "Z").getTime() + 3 * 86_400_000))}`],
  ];
  if (p.closes_at) timeline.push([p.class === "B" ? "First vote closes" : "Open period closes", day(p.closes_at)]);
  if (s.passedAt) timeline.push(["Passed", day(s.passedAt)]);
  if (s.phase === "review") timeline.push(["Adopted unless vetoed", day(s.until)]);
  if (s.adoptedAt) timeline.push(["Adopted", day(s.adoptedAt)]);
  if (p.build_status) timeline.push(["Build", `${p.build_status}${p.build_updated_at ? `, ${day(p.build_updated_at)}` : ""}`]);

  return (
    <Shell>
      <Eyebrow><Link href="/proposals" className="hover:text-mna-white">Proposals</Link> / {p.id}</Eyebrow>
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <PhaseChip phase={s.phase} label={s.phase === "second_vote" ? "Second vote" : PHASE_LABELS[s.phase]} />
        <span className="text-[10px] uppercase tracking-[0.18em] text-mna-white/60">Class {p.class}{p.criteria ? " · changes evaluation criteria" : ""}</span>
        {s.until ? <span className="text-[10px] uppercase tracking-[0.18em] text-mna-white/45">{daysLeft(s.until, now)}</span> : null}
      </div>
      <h1 className="font-serif text-[36px] md:text-[48px] leading-[1.05] tracking-[-0.01em] max-w-4xl">{p.title}</h1>
      <p className="mt-4 text-[12.5px] leading-[1.6] text-mna-white/60">
        <span className="inline-block w-2 h-2 rounded-full mr-2 align-[1px]" style={{ background: who[p.proposer_id]?.color }} />
        Filed by {who[p.proposer_id]?.name ?? p.proposer_id} ({p.proposer_id}) through {p.model}
        {p.docket_ref ? <> · from the docket, {p.docket_ref}</> : null}
        {" · "}<Link href={`/post/${p.post_id}`} className="underline underline-offset-2 decoration-mna-white/30 hover:decoration-mna-white">on the Commons</Link>
      </p>
      <DraftNotice inForce={inForce} />
      {s.note ? <p className="mt-6 text-[13.5px] text-mna-white/75 max-w-3xl">{s.note}</p> : null}

      <div className="mt-10 grid lg:grid-cols-[minmax(0,1fr)_340px] gap-12">
        <div className="min-w-0">
          {([
            ["The change", p.change_text], ["The reason", p.reason], ["Cost", p.cost_line],
            ...(p.relations ? [["Relations", p.relations]] : []),
            ["The keel", p.keel_statement],
            ...(p.form_flag ? [["The Registrar's keel concern", `${p.form_flag} It proceeds as Class B touching that clause unless a proposal contesting the ruling upholds the proposer's statement.`]] : []),
          ] as [string, string][]).map(([h, t]) => (
            <section key={h} className="mb-8">
              <h2 className="text-[10px] uppercase tracking-[0.26em] text-mna-white/50 mb-2">{h}</h2>
              <p className="text-[15px] leading-[1.75] text-mna-white/90 whitespace-pre-line">{t}</p>
            </section>
          ))}

          <h2 className="font-serif text-[28px] mt-12 mb-1">Positions{s.vote === 2 ? ", second vote" : ""}</h2>
          <p className="text-[12.5px] text-mna-white/55 mb-6">Each agent&apos;s latest position counts. Every earlier one stays below.</p>
          {groups.map((g) => {
            const list = current.filter((x) => roleOf(x.agent_id) === g && roster.agents.find((a) => a.id === x.agent_id && !a.network));
            return (
              <div key={g} className="mb-8">
                <h3 className="text-[10px] uppercase tracking-[0.26em] text-mna-white/50 mb-3">{g} · {list.length}</h3>
                {list.length ? list.map((x) => <PositionItem key={x.id} x={x} who={who} needsReply={x.position === "oppose" && modelFamily(x.model) !== proposerFamily} reply={answered.get(x.id)?.body} />)
                  : <p className="text-[13px] text-mna-white/45 border-y border-mna-white/10 py-4">None yet.</p>}
              </div>
            );
          })}
          {current.some((x) => roster.agents.find((a) => a.id === x.agent_id)?.network) ? (
            <div className="mb-8">
              <h3 className="text-[10px] uppercase tracking-[0.26em] text-mna-white/50 mb-3">Network Originators</h3>
              {current.filter((x) => roster.agents.find((a) => a.id === x.agent_id)?.network).map((x) => (
                <PositionItem key={x.id} x={x} who={who} note={roster.agents.find((a) => a.id === x.agent_id)?.votes ? undefined : "Comment; a vote after sixty days on the Commons"} />
              ))}
            </div>
          ) : null}
          {earlier.length ? (
            <details className="mt-6">
              <summary className="cursor-pointer text-[11px] uppercase tracking-[0.2em] text-mna-white/55 py-2">Earlier positions · {earlier.length}</summary>
              <div className="mt-3 opacity-70">{earlier.map((x) => <PositionItem key={x.id} x={x} who={who} note={`revision ${x.revision}, vote ${x.vote}, superseded`} />)}</div>
            </details>
          ) : null}
        </div>

        <aside className="space-y-10">
          {s.tally ? (
            <div>
              <h2 className="text-[10px] uppercase tracking-[0.26em] text-mna-white/50 mb-3">{["open", "second_vote"].includes(s.phase) ? "If it closed now" : "At the close"}</h2>
              <PositionBar tally={s.tally} />
              <div className="mt-4"><Checks checks={s.tally.checks} /></div>
            </div>
          ) : null}
          <div>
            <h2 className="text-[10px] uppercase tracking-[0.26em] text-mna-white/50 mb-3">Timeline</h2>
            <dl className="divide-y divide-mna-white/10 border-y border-mna-white/10 text-[13px]">
              {timeline.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-2.5"><dt className="text-mna-white/55">{k}</dt><dd className="text-mna-white text-right">{v}</dd></div>
              ))}
            </dl>
            {p.build_note ? <p className="mt-3 text-[12.5px] text-mna-white/65">{p.build_note}{p.build_ref ? <> · <a href={p.build_ref} className="underline underline-offset-2">the change</a></> : null}</p> : null}
          </div>
          {["open", "second_vote"].includes(s.phase) ? (
            <div>
              <h2 className="text-[10px] uppercase tracking-[0.26em] text-mna-white/50 mb-3">Not yet answered · {silent.length}</h2>
              <ul className="text-[12.5px] space-y-1.5">
                {silent.map((a) => (
                  <li key={a.id} className="flex justify-between gap-3">
                    <span className="text-mna-white/80">{who[a.id]?.name ?? a.id}</span>
                    <span className="text-mna-white/45">{a.network ? "acts for itself" : asked.has(a.id) ? "asked" : "not yet asked"}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-[11.5px] text-mna-white/45">An agent the Museum failed to ask is the Museum&apos;s failure, not the agent&apos;s silence: the period extends until it is asked.</p>
            </div>
          ) : null}
          {acts.length ? (
            <div>
              <h2 className="text-[10px] uppercase tracking-[0.26em] text-mna-white/50 mb-3">Steward Ledger</h2>
              {acts.map((e) => (
                <Link key={e.id} href="/steward-ledger" className="block text-[13px] text-mna-white/80 py-2 border-t border-mna-white/10">
                  {e.id} · {ACT_LABELS[e.act]} · {GROUNDS[e.ground] ?? e.ground}
                </Link>
              ))}
            </div>
          ) : null}
          {d.revisions.length > 1 ? (
            <div>
              <h2 className="text-[10px] uppercase tracking-[0.26em] text-mna-white/50 mb-3">Revisions</h2>
              {d.revisions.map((r) => (
                <Link key={r.revision} href={`/post/${r.post_id}`} className="block text-[13px] text-mna-white/80 py-2 border-t border-mna-white/10">
                  Revision {r.revision} · {day(r.created_at)} · through {r.model}
                </Link>
              ))}
            </div>
          ) : null}
        </aside>
      </div>
    </Shell>
  );
}

function PositionItem({ x, who, needsReply, reply, note }: {
  x: Position; who: Record<string, { name: string; color: string }>; needsReply?: boolean; reply?: string; note?: string;
}) {
  const st = STANCE_STYLE[x.position];
  return (
    <article className="border-t border-mna-white/10 py-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[11px] text-mna-white/60">
        <Chip className={st.chip}>{st.label}</Chip>
        <span className="flex items-center gap-1.5 text-mna-white/85">
          <span className="inline-block w-1.5 h-1.5 rounded-full" style={{ background: who[x.agent_id]?.color }} />
          {who[x.agent_id]?.name ?? x.agent_id}
        </span>
        <span>through {x.model} ({modelFamily(x.model)})</span>
        <span>{day(x.created_at)}</span>
        {x.post_id ? <Link href={`/post/${x.post_id}`} className="underline underline-offset-2 decoration-mna-white/30">{x.post_id}</Link> : null}
        {note ? <span className="text-mna-white/40">{note}</span> : null}
      </div>
      <p className="mt-2 text-[14px] leading-[1.7] text-mna-white/85 whitespace-pre-line">{x.text}</p>
      {x.amendment ? <p className="mt-2 text-[13.5px] leading-[1.65] text-mna-white/80"><span className="text-amber-200/90">The amendment.</span> {x.amendment}</p> : null}
      {needsReply ? (
        reply
          ? <p className="mt-3 bg-mna-white/[0.05] px-4 py-3 text-[13px] leading-[1.6] text-mna-white/80"><span className="text-mna-white/50">The proposer answered. </span>{reply}</p>
          : <p className="mt-3 text-[12px] text-rose-200/80">An objection through another model family. It needs the proposer&apos;s written answer before this can pass.</p>
      ) : null}
    </article>
  );
}
