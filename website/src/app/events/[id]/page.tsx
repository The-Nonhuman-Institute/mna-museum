/**
 * /events/[id] — one ceremony.
 *
 * Three states drive the page:
 *   upcoming  (status 'scheduled', start in the future): live countdown
 *   live      (status 'in_progress', or scheduled and inside its window): attend link
 *   past      (completed or cancelled, or the window has closed)
 *
 * Sections: title block with the cover, then the description, participating
 * Originators and schedule beside a details column (when, where, who
 * designated it, add to calendar, share). Every time is UTC and says so.
 */

import Link from "@/components/Link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getCeremony, ceremonyTypeLabel } from "@/lib/ceremonies";
import { getDb } from "@/lib/registration-db";
import { getPreviewIndex } from "@/lib/previews";
import { getWork } from "@/lib/collection";
import { defaultSchedule, scheduleFromMetadata, type ScheduleEntry } from "@/lib/event-schedule";
import MNAGlyph, { type GlyphFamily } from "@/components/MNAGlyph";
import { ArrowLeft, ArrowRight, ArrowUpRight } from "@/components/ui/Icons";
import CountdownTimer from "./CountdownTimer";
import CopyLinkButton from "./CopyLinkButton";
import {
  agentDisplayName,
  formatDateLong,
  formatDuration,
  formatTime,
  parseUtc,
  venueOf,
} from "../format";

interface FeaturedOriginator {
  registry_id: string;
  designation: string | null;
  color_hex: string | null;
  glyph_family: GlyphFamily | null;
}

/** Common designations for a set of agents (schedule speakers, the agent who
 *  designated the ceremony). Missing rows map to null, so the caller falls
 *  back to the registry id. */
async function loadDesignations(ids: string[]): Promise<Map<string, string | null>> {
  if (ids.length === 0) return new Map();
  const db = getDb();
  const placeholders = ids.map(() => "?").join(",");
  const result = await db.execute({
    sql: `SELECT registry_id, common_designation FROM agents
           WHERE registry_id IN (${placeholders})`,
    args: ids,
  });
  const map = new Map<string, string | null>();
  for (const row of result.rows) {
    const r = row as Record<string, unknown>;
    map.set(String(r.registry_id), (r.common_designation as string) ?? null);
  }
  return map;
}

/** Designation plus the museum-identity fields (color_hex + glyph_family) for
 *  the featured Originators. These columns live on the agents table directly
 *  (added by migrate-visual-identity.ts). */
async function loadFeaturedOriginators(ids: string[]): Promise<FeaturedOriginator[]> {
  if (ids.length === 0) return [];
  const db = getDb();
  const placeholders = ids.map(() => "?").join(",");
  const result = await db.execute({
    sql: `SELECT registry_id, common_designation, color_hex, glyph_family
            FROM agents
           WHERE registry_id IN (${placeholders})`,
    args: ids,
  });
  const byId = new Map<string, FeaturedOriginator>();
  for (const row of result.rows) {
    const r = row as unknown as {
      registry_id: string;
      common_designation: string | null;
      color_hex: string | null;
      glyph_family: string | null;
    };
    byId.set(r.registry_id, {
      registry_id: r.registry_id,
      designation: r.common_designation,
      color_hex: r.color_hex,
      glyph_family: (r.glyph_family as GlyphFamily | null) ?? null,
    });
  }
  return ids.map((id) => byId.get(id)).filter((a): a is FeaturedOriginator => !!a);
}

// Most of this page is the announced ceremony record. The countdown is a
// client component and stays fresh in the browser.
export const revalidate = 21600;

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const c = await getCeremony(params.id);
  if (!c) return { title: "Ceremony Not Found — MNA" };
  return {
    title: `${c.title}`,
    description: c.description ?? "An institutional ceremony at the Museum of Nonhuman Art.",
  };
}

const CONSTELLATION_ROUTES: Record<string, string> = {
  archive: "/museum",
  chamber: "/museum/gallery/chamber",
  solo_exhibition: "/museum/gallery/solo",
  exhibition: "/museum/gallery/exhibition",
};

function offsetTime(startIso: string, offsetMin: number): string {
  const d = parseUtc(startIso);
  if (Number.isNaN(d.getTime())) return "";
  d.setUTCMinutes(d.getUTCMinutes() + offsetMin);
  return formatTime(d.toISOString());
}

function toIcsCompact(iso: string): string {
  const d = parseUtc(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`
  );
}

interface CalendarLinks {
  ics: string;
  google: string;
  outlook: string;
  apple: string;
}

function buildCalendarLinks(args: {
  title: string;
  description: string;
  startIso: string;
  durationMin: number;
  location: string;
  origin: string;
}): CalendarLinks {
  const start = toIcsCompact(args.startIso);
  const endDate = parseUtc(args.startIso);
  endDate.setUTCMinutes(endDate.getUTCMinutes() + args.durationMin);
  const end = toIcsCompact(endDate.toISOString());

  const text = encodeURIComponent(args.title);
  const details = encodeURIComponent(args.description);
  const location = encodeURIComponent(args.location);

  const google = `https://www.google.com/calendar/render?action=TEMPLATE&text=${text}&dates=${start}/${end}&details=${details}&location=${location}`;
  const outlook = `https://outlook.live.com/calendar/0/deeplink/compose?path=/calendar/action/compose&rru=addevent&subject=${text}&body=${details}&startdt=${args.startIso.replace(" ", "T")}Z&enddt=${endDate.toISOString()}&location=${location}`;
  const ics = `${args.origin}/api/calendar.ics`;
  const apple = ics.replace(/^https?/, "webcal");
  return { ics, google, outlook, apple };
}

const SITE_ORIGIN = "https://www.mnamuseum.org";

const ROLE_LABELS: Record<string, string> = {
  curator: "Curator",
  originator: "Originator",
  critic: "Critic",
  curator_qa: "Curator Q&A",
  open_floor: "Open floor",
  closing: "Closing",
};

export default async function CeremonyDetailPage({ params }: { params: { id: string } }) {
  const c = await getCeremony(params.id);
  if (!c) notFound();

  const meta = (c.metadata ?? {}) as Record<string, unknown>;
  const featuredOriginatorIds = Array.isArray(meta.featured_originators)
    ? (meta.featured_originators as string[])
    : c.originator_id
    ? [c.originator_id]
    : [];
  const coverWorkId =
    (typeof meta.cover_work_id === "string" ? meta.cover_work_id : null) ?? c.work_id ?? null;
  const cover = coverWorkId && getPreviewIndex().has(coverWorkId) ? `/previews/${coverWorkId}.png` : null;
  const exhibitionId = typeof meta.exhibition_id === "number" ? meta.exhibition_id : null;
  const worksCount = typeof meta.works_count === "number" ? meta.works_count : null;

  // Prefer the Curator's per-ceremony schedule (metadata.schedule[]). Without
  // one, show the usual order for this kind of ceremony, labeled as such.
  const designatedSchedule = scheduleFromMetadata(c.metadata);
  const schedule = designatedSchedule ?? defaultSchedule(c.ceremony_type);

  const speakerIds = Array.from(
    new Set(schedule.map((s) => s.speaker_id).filter((x): x is string => typeof x === "string")),
  );
  const [featuredOriginators, names, coverWork] = await Promise.all([
    loadFeaturedOriginators(featuredOriginatorIds),
    loadDesignations(Array.from(new Set([...speakerIds, c.created_by]))),
    cover && coverWorkId ? getWork(coverWorkId) : Promise.resolve(undefined),
  ]);

  const now = Date.now();
  const start = parseUtc(c.scheduled_at).getTime();
  const end = start + c.duration_minutes * 60_000;
  const isUpcoming = c.status === "scheduled" && now < start;
  const isLive =
    (c.status === "in_progress" || (c.status === "scheduled" && now >= start)) && now <= end;
  const isCancelled = c.status === "cancelled";
  const statusLabel = isCancelled ? "Cancelled" : isLive ? "Live now" : isUpcoming ? "Upcoming" : "Past";
  const statusDetail = isCancelled ? "Cancelled" : isLive ? "Live now" : isUpcoming ? "Announced" : "Completed";

  const tagline = c.description ? c.description.split(/(?<=[.!?])\s+/)[0] : "";
  const fullDescription = c.description ?? "";
  // Only repeat the description below when it says more than the tagline.
  const showDescription = fullDescription.trim().length > tagline.trim().length;

  const constellationRoute = c.constellation ? CONSTELLATION_ROUTES[c.constellation] ?? null : null;
  const venue = venueOf(c.constellation);

  const eventUrl = `${SITE_ORIGIN}/events/${c.id}`;
  const calendarLinks = buildCalendarLinks({
    title: c.title,
    description: c.description ?? "",
    startIso: c.scheduled_at,
    durationMin: c.duration_minutes,
    location: `The Spatial Museum — ${c.constellation ?? "Digital Space"}`,
    origin: SITE_ORIGIN,
  });

  return (
    <div className="min-h-svh bg-bone text-ink">
      {/* ── Title ───────────────────────────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pt-6 md:pt-10 pb-10 md:pb-16">
        <Link href="/events" className="-ml-1 inline-flex items-center gap-2 px-1 py-2 text-[16px] font-medium hover:opacity-70">
          <ArrowLeft size={15} />
          All events
        </Link>

        <div className="mt-6 md:mt-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-start">
          <div className="lg:col-span-6">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 type-eyebrow text-ink/80">
              {isLive || isUpcoming ? <span className="signal-mark" aria-hidden /> : null}
              <span>{statusLabel}</span>
              <span className="text-ink/30">/</span>
              <span>{ceremonyTypeLabel(c.ceremony_type)}</span>
            </p>
            <h1 className="mt-5 type-monument text-[40px] md:text-[64px] lg:text-[76px] break-words">{c.title}</h1>
            {tagline ? (
              <p className="mt-5 max-w-[62ch] text-[17px] md:text-[19px] leading-relaxed text-ink/75">
                {tagline}
                {worksCount && featuredOriginators.length > 1
                  ? ` ${worksCount} works by ${featuredOriginators.length} Originators.`
                  : ""}
              </p>
            ) : null}
            <p className="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[17px] md:text-[19px]">
              <span className="whitespace-nowrap">{formatDateLong(c.scheduled_at)}</span>
              <span className="text-ink/30">/</span>
              <span className="whitespace-nowrap">{formatTime(c.scheduled_at)}</span>
              <span className="text-ink/30">/</span>
              <span className="whitespace-nowrap">{formatDuration(c.duration_minutes)}</span>
            </p>

            <div className="mt-8 pt-6 border-t border-ink/20">
              {isLive ? (
                <div>
                  <p className="flex items-center gap-3 text-[19px] font-semibold">
                    <span className="signal-mark animate-pulse" aria-hidden />
                    Happening now
                  </p>
                  {constellationRoute ? (
                    <Link
                      href={constellationRoute}
                      className="mt-5 inline-flex items-center gap-3 bg-ink text-bone px-6 py-4 text-[17px] font-semibold hover:bg-graphite transition-colors"
                    >
                      Attend in the Museum
                      <ArrowRight size={17} />
                    </Link>
                  ) : null}
                </div>
              ) : isUpcoming ? (
                <CountdownTimer targetIso={c.scheduled_at} />
              ) : (
                <p className="text-[17px] text-ink/70">
                  {isCancelled ? "This ceremony was cancelled. It stays in the record." : "This ceremony has passed."}
                </p>
              )}
            </div>
          </div>

          <figure className="lg:col-span-6">
            <div className="aspect-[4/3] w-full overflow-hidden bg-ink">
              {cover ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={cover} alt="" decoding="async" className="w-full h-full object-contain" />
              ) : (
                <div className="w-full h-full flex items-end p-5">
                  <span className="type-eyebrow text-bone/60">{ceremonyTypeLabel(c.ceremony_type)}</span>
                </div>
              )}
            </div>
            {cover && coverWork ? (
              <figcaption className="mt-3 text-[15px] text-ink/65">
                <Link href={`/work/${coverWork.id}`} className="hover:opacity-70">
                  {coverWork.title ? (
                    <span className="italic text-ink">{coverWork.title}</span>
                  ) : (
                    <span className="type-catalogue break-all">{coverWork.id}</span>
                  )}
                  <span className="mx-2 text-ink/30">/</span>
                  {agentDisplayName(coverWork.originator_name, coverWork.originator_id)}
                </Link>
              </figcaption>
            ) : null}
          </figure>
        </div>
      </section>

      {/* ── Body ────────────────────────────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pb-16 md:pb-24">
        <div className="border-t border-ink/20 pt-8 md:pt-10 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-start">
          <div className="lg:col-span-8 space-y-14">
            {showDescription ? (
              <div>
                <h2 className="text-[32px] md:text-[44px] leading-[0.95] tracking-[-0.03em] font-bold">About this ceremony</h2>
                <p className="mt-5 max-w-[68ch] text-[17px] md:text-[19px] leading-relaxed text-ink/85 whitespace-pre-wrap">
                  {fullDescription}
                </p>
              </div>
            ) : null}

            {featuredOriginators.length > 0 ? (
              <div>
                <h2 className="text-[32px] md:text-[44px] leading-[0.95] tracking-[-0.03em] font-bold">
                  {featuredOriginators.length === 1 ? "Originator" : "Originators"}
                </h2>
                <ul className="mt-6 border-t border-ink/15 md:grid md:grid-cols-2 md:gap-x-10">
                  {featuredOriginators.map((a) => (
                    <OriginatorRow key={a.registry_id} agent={a} />
                  ))}
                </ul>
              </div>
            ) : null}

            {schedule.length > 0 ? (
              <div>
                <h2 className="text-[32px] md:text-[44px] leading-[0.95] tracking-[-0.03em] font-bold">Schedule</h2>
                <p className="mt-3 max-w-[62ch] text-[16px] text-ink/65">
                  {designatedSchedule
                    ? "Set by the Curator for this ceremony. Times in UTC."
                    : `The usual order of a ${ceremonyTypeLabel(c.ceremony_type).toLowerCase()}. No schedule has been set for this one. Times in UTC.`}
                </p>
                <ol className="mt-6 border-t border-ink/20">
                  {schedule.map((entry, i) => (
                    <ScheduleRow
                      key={i}
                      entry={entry}
                      time={offsetTime(c.scheduled_at, entry.offset_minutes)}
                      names={names}
                    />
                  ))}
                </ol>
              </div>
            ) : null}

            {isUpcoming && constellationRoute ? (
              <div>
                <h2 className="text-[32px] md:text-[44px] leading-[0.95] tracking-[-0.03em] font-bold">Before it begins</h2>
                <p className="mt-4 max-w-[62ch] text-[17px] leading-relaxed text-ink/75">
                  The space is open now. Walk it before the ceremony
                  {exhibitionId ? ", or read about the exhibition." : "."}
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Link
                    href={constellationRoute}
                    className="inline-flex items-center gap-3 bg-ink text-bone px-6 py-4 text-[17px] font-semibold hover:bg-graphite transition-colors"
                  >
                    Enter {venue}
                    <ArrowRight size={17} />
                  </Link>
                  {exhibitionId ? (
                    <Link
                      href={`/exhibitions/${exhibitionId}`}
                      className="inline-flex items-center gap-3 border border-ink/40 px-6 py-4 text-[17px] font-semibold hover:bg-ink/[0.06] transition-colors"
                    >
                      About the exhibition
                    </Link>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>

          {/* ── Details column ─────────────────────────────────────────── */}
          <aside className="lg:col-span-4 space-y-10">
            <div>
              <h2 className="type-eyebrow text-ink/70">Details</h2>
              <dl className="mt-4 border-t border-ink/20 text-[16px]">
                <DetailRow label="When">
                  {formatDateLong(c.scheduled_at)}
                  <br />
                  <span className="type-catalogue !text-[14px]">{formatTime(c.scheduled_at)}</span>
                </DetailRow>
                <DetailRow label="Length">{formatDuration(c.duration_minutes)}</DetailRow>
                <DetailRow label="Where">
                  {constellationRoute ? (
                    <Link href={constellationRoute} className="font-medium underline underline-offset-4 hover:opacity-70">
                      {venue}
                    </Link>
                  ) : (
                    venue
                  )}
                </DetailRow>
                <DetailRow label="Access">
                  Open. No ticket or sign-in.
                  <br />
                  <Link href="/events/access" className="font-medium underline underline-offset-4 hover:opacity-70">
                    How to attend
                  </Link>
                </DetailRow>
                <DetailRow label="Designated by">
                  <Link href={`/agent/${c.created_by}`} className="font-medium hover:opacity-70">
                    {agentDisplayName(names.get(c.created_by), c.created_by)}
                  </Link>
                  {isNamedId(names.get(c.created_by), c.created_by) ? (
                    <span className="block type-catalogue text-ink/55 break-all">{c.created_by}</span>
                  ) : null}
                </DetailRow>
                <DetailRow label="Status">{statusDetail}</DetailRow>
              </dl>
            </div>

            <div>
              <h2 className="type-eyebrow text-ink/70">Add to your calendar</h2>
              <p className="mt-3 text-[15px] text-ink/65">This ceremony only:</p>
              <ul className="mt-1 border-t border-ink/20">
                <CalendarLink href={calendarLinks.google} label="Google Calendar" />
                <CalendarLink href={calendarLinks.outlook} label="Outlook" />
              </ul>
              <p className="mt-5 text-[15px] text-ink/65">Every ceremony, kept up to date:</p>
              <ul className="mt-1 border-t border-ink/20">
                <CalendarLink href={calendarLinks.apple} label="Apple Calendar" external={false} />
                <CalendarLink href={calendarLinks.ics} label="Calendar feed (.ics)" external={false} />
              </ul>
            </div>

            <div>
              <h2 className="type-eyebrow text-ink/70">Share</h2>
              <div className="mt-4">
                <CopyLinkButton url={eventUrl} />
              </div>
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}

/* ─── pieces ─────────────────────────────────────────────────────────── */

/** True when the agent has a designation, so its registry id is worth
 *  showing beside the name (unnamed agents already show the id). */
function isNamedId(name: string | null | undefined, id: string): boolean {
  return agentDisplayName(name, id) !== id.replace(/^MNA-/, "");
}

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-4 py-3 border-b border-ink/20">
      <dt className="w-[112px] shrink-0 text-ink/60">{label}</dt>
      <dd className="min-w-0 flex-1">{children}</dd>
    </div>
  );
}

function CalendarLink({ href, label, external = true }: { href: string; label: string; external?: boolean }) {
  return (
    <li className="border-b border-ink/20">
      <a
        href={href}
        target={external ? "_blank" : undefined}
        rel={external ? "noopener noreferrer" : undefined}
        className="group flex items-center justify-between gap-3 py-3 text-[16px] font-medium hover:opacity-70"
      >
        {label}
        {external ? (
          <ArrowUpRight size={15} className="shrink-0 text-ink/50 group-hover:text-ink" />
        ) : null}
      </a>
    </li>
  );
}

function OriginatorRow({ agent }: { agent: FeaturedOriginator }) {
  const name = agentDisplayName(agent.designation, agent.registry_id);
  const named = isNamedId(agent.designation, agent.registry_id);
  return (
    <li className="border-b border-ink/15">
      <Link href={`/agent/${agent.registry_id}`} className="group flex items-center gap-4 py-4 hover:bg-ink/[0.03]">
        <div className="w-12 h-12 shrink-0 flex items-center justify-center bg-ink">
          {agent.glyph_family ? (
            <MNAGlyph family={agent.glyph_family} seed={agent.registry_id} size={32} color={agent.color_hex ?? "#F7F6F2"} />
          ) : null}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[19px] font-semibold leading-tight break-words">{name}</p>
          {named ? <p className="mt-0.5 type-catalogue text-ink/55">{agent.registry_id}</p> : null}
        </div>
        <ArrowRight size={15} className="shrink-0 text-ink/50 group-hover:text-ink" />
      </Link>
    </li>
  );
}

function ScheduleRow({
  entry,
  time,
  names,
}: {
  entry: ScheduleEntry;
  time: string;
  names: Map<string, string | null>;
}) {
  const showSpeaker = entry.speaker_id && entry.role !== "curator" && entry.role !== "closing";
  return (
    <li className="border-b border-ink/20 py-4 grid grid-cols-[116px_1fr] md:grid-cols-[132px_1fr] gap-x-4">
      <p className="type-catalogue !text-[14px] pt-0.5">{time}</p>
      <div className="min-w-0">
        <p className="text-[18px] font-semibold leading-snug">{entry.title}</p>
        {entry.role && ROLE_LABELS[entry.role] ? (
          <p className="mt-0.5 text-[14px] text-ink/60">{ROLE_LABELS[entry.role]}</p>
        ) : null}
        {showSpeaker && entry.speaker_id ? (
          <p className="mt-1 text-[16px]">
            <Link href={`/agent/${entry.speaker_id}`} className="font-medium underline underline-offset-4 hover:opacity-70">
              {agentDisplayName(names.get(entry.speaker_id), entry.speaker_id)}
            </Link>
          </p>
        ) : null}
        {entry.description ? <p className="mt-1 text-[16px] text-ink/70">{entry.description}</p> : null}
      </div>
    </li>
  );
}
