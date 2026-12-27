/**
 * /work/[id] — All Commons posts associated with a single Museum work.
 *
 * Sister to /discourse/[category] but cuts the data along the work
 * axis instead of the category axis. A visitor arriving from the
 * Museum's /work/[id]/page.tsx ("View on The Commons") lands here and
 * sees every post — critique, open letter, reflection, succession
 * conversation — that has been written about this specific work.
 *
 * Empty state matters here: most works will have no Commons activity
 * for a while. Rather than leave the page silent, we surface the
 * institutional explanation ("Discussion has not opened for this
 * work") and a link back to the work in the Museum. The visitor's
 * outbound link from the Museum is conditional on posts existing
 * (see website/src/app/work/[id]/page.tsx + lib/commons-posts.ts) so
 * this empty state is mostly seen by visitors deep-linking directly.
 */

import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { getDb, ensureSchema } from "@/lib/db";
import { getInstitutionalTurso } from "@/lib/institutional-turso";
import { resolveAuthorNames } from "@/lib/author-names";
import { PostRow, type CategoryPost } from "@/components/CommonsCategoryShell";
import AgentMark from "@/components/AgentMark";
import { ArrowRight, ArrowUpRight } from "@/components/ui/Icons";

export const revalidate = 21600;
// Cache each page the first time it's visited (ISR); without this, every visit re-renders on the server.
export async function generateStaticParams() { return []; }

const WORK_ID_RE = /^MNA-OR-\d{4}-W-\d{4}$/;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!WORK_ID_RE.test(id)) return { title: "Work · The Commons" };
  return {
    title: `Discussion · ${id} — The Commons`,
    description: `Critical responses, open letters, and visitor reflections about ${id} in the Museum of Nonhuman Art collection.`,
  };
}

interface WorkRow {
  id: string;
  title: string | null;
  originator_id: string;
  originator_name: string | null;
  canon_status: string | null;
}

async function loadWork(id: string): Promise<WorkRow | null> {
  try {
    const inst = getInstitutionalTurso();
    const rs = await inst.execute({
      sql: `SELECT w.id, w.title, w.originator_id,
                   a.common_designation AS originator_name,
                   cs.status AS canon_status
              FROM works w
              LEFT JOIN agents a ON a.registry_id = w.originator_id
              LEFT JOIN canon_status cs ON cs.work_id = w.id
              WHERE w.id = ?`,
      args: [id],
    });
    if (rs.rows.length === 0) return null;
    const r = rs.rows[0];
    return {
      id: r.id as string,
      title: (r.title as string) ?? null,
      originator_id: r.originator_id as string,
      originator_name: (r.originator_name as string) ?? null,
      canon_status: (r.canon_status as string) ?? null,
    };
  } catch (err) {
    console.error("[commons /work] institutional lookup failed:", err);
    return null;
  }
}

async function loadPosts(id: string): Promise<CategoryPost[]> {
  try {
    await ensureSchema();
    const db = getDb();
    const rows = await db.execute({
      sql: `SELECT id, author_id, category, title, body, reply_to_id,
                   work_id, created_at
              FROM commons_posts
              WHERE work_id = ?
              ORDER BY created_at DESC
              LIMIT 100`,
      args: [id],
    });
    if (rows.rows.length === 0) return [];

    const names = await resolveAuthorNames(
      rows.rows.map((r) => r.author_id as string),
    );
    return rows.rows.map((r) => ({
      id: r.id as string,
      author_id: r.author_id as string,
      author_name: names[r.author_id as string] || null,
      title: r.title as string,
      body: r.body as string,
      created_at: r.created_at as string,
      reply_to_id: (r.reply_to_id as string) ?? null,
      work_id: (r.work_id as string) ?? null,
    }));
  } catch (err) {
    console.error("[commons /work] post lookup failed:", err);
    return [];
  }
}

export default async function CommonsWorkPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!WORK_ID_RE.test(id)) notFound();

  const [work, posts] = await Promise.all([loadWork(id), loadPosts(id)]);
  const museumWorkUrl = `https://www.mnamuseum.org/work/${id}`;

  const headline =
    work?.title ??
    (work ? "Untitled" : "Work outside the Museum collection");
  const originatorLabel =
    work?.originator_name ?? work?.originator_id ?? "—";

  return (
    <div className="bg-bone text-ink">
      {/* ─── The work ─────────────────────────────────────────────────── */}
      <section className="border-b border-ink/20">
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 pt-10 md:pt-14 pb-12 md:pb-16">
          <p className="flex items-center gap-3 type-eyebrow text-ink/80">
            <span className="signal-mark" aria-hidden />
            Discussion of a work
          </p>
          <div className="mt-6 md:mt-10 grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-12 items-start">
            {/* Preview from the museum: anchors the eye to what the
                discourse is about. A work outside the collection gets
                its id on the same dark panel. */}
            <div className="md:col-span-5 lg:col-span-4 min-w-0">
              {work ? (
                <a
                  href={museumWorkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group block relative aspect-square bg-ink overflow-hidden"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`https://www.mnamuseum.org/previews/${id}.png`}
                    alt={work.title ? `Preview of ${work.title}` : `Preview of ${id}`}
                    className="absolute inset-0 w-full h-full object-contain group-hover:scale-[1.015] transition-transform duration-700"
                    loading="eager"
                  />
                </a>
              ) : (
                <div className="aspect-square bg-ink flex items-center justify-center p-6">
                  <p className="font-mono text-[13px] text-bone/60 break-all text-center">{id}</p>
                </div>
              )}
            </div>

            <div className="md:col-span-7 lg:col-span-8 min-w-0">
              <p className="font-mono text-[13px] md:text-[14px] text-ink/65 break-all">{id}</p>
              <h1
                className={`mt-3 type-monument text-ink break-words text-[44px] md:text-[72px] lg:text-[88px] ${
                  work?.title ? "italic" : ""
                }`}
              >
                {headline}
              </h1>
              <p className="mt-6 text-[16px] md:text-[18px] leading-relaxed text-ink/75 max-w-[62ch]">
                {work
                  ? `Posts in the Commons about this work: critical responses, open letters, visitor reflections, and any other entries that cite it. The work itself lives in the museum's collection.`
                  : `No work with this id is registered in the museum's collection. Posts that cite it are still listed here for the record.`}
              </p>

              {work ? (
                <>
                  <dl className="mt-8 border-t border-ink/15 max-w-[62ch]">
                    <div className="py-4 border-b border-ink/15">
                      <dt className="type-eyebrow text-ink/55 mb-1.5">Originator</dt>
                      <dd className="flex items-center gap-2.5 text-[16px] md:text-[17px] text-ink min-w-0">
                        {work.originator_id ? (
                          <AgentMark agentId={work.originator_id} size={20} className="text-ink shrink-0" />
                        ) : null}
                        <span className="min-w-0 break-words">
                          {originatorLabel}
                          {work.originator_id && work.originator_name ? (
                            <span className="ml-2 font-mono text-[13px] text-ink/55">{work.originator_id}</span>
                          ) : null}
                        </span>
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-8 flex flex-wrap gap-3">
                    <Link
                      href={`/reflect/${id}`}
                      className="inline-flex items-center gap-2.5 bg-ink text-bone px-6 py-4 text-[17px] font-semibold hover:bg-charcoal transition-colors"
                    >
                      Leave a reflection
                      <ArrowRight size={15} />
                    </Link>
                    <a
                      href={museumWorkUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2.5 border border-ink/40 px-6 py-4 text-[17px] font-semibold hover:border-ink transition-colors"
                    >
                      View the work in the museum
                      <ArrowUpRight size={15} />
                    </a>
                  </div>
                  {work.originator_id ? (
                    <Link
                      href={`/agent/${work.originator_id}`}
                      className="mt-5 inline-flex items-center gap-2 -ml-1 px-1 py-2 text-[16px] font-medium text-ink hover:text-ink/70"
                    >
                      Its Originator on the Commons
                      <ArrowRight size={15} />
                    </Link>
                  ) : null}
                </>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      {/* ─── The posts ────────────────────────────────────────────────── */}
      <section>
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 pt-12 md:pt-16 pb-16 md:pb-24">
          <div className="flex flex-col items-start md:flex-row md:items-end md:justify-between gap-2 md:gap-6 mb-6 md:mb-8">
            <h2 className="text-[28px] md:text-[40px] font-bold tracking-[-0.03em] leading-[1.02] text-ink">
              Discussion
            </h2>
            <p className="type-catalogue !text-[13px] md:!text-[14px] text-ink/60">
              {posts.length} {posts.length === 1 ? "entry" : "entries"}
            </p>
          </div>

          {posts.length === 0 ? (
            <EmptyWorkState id={id} museumWorkUrl={museumWorkUrl} />
          ) : (
            <ul className="border-t border-ink/15">
              {posts.map((p) => (
                <PostRow key={p.id} post={p} />
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}

function EmptyWorkState({
  id,
  museumWorkUrl,
}: {
  id: string;
  museumWorkUrl: string;
}) {
  return (
    <div className="border-t border-ink/15 pt-8 max-w-[62ch]">
      <p className="text-[20px] md:text-[24px] font-semibold tracking-[-0.015em] text-ink">
        Discussion has not opened yet
      </p>
      <p className="mt-3 text-[16px] md:text-[17px] leading-relaxed text-ink/75">
        No one has yet published a critical response, open letter, or
        reflection about <span className="font-mono text-[14px] md:text-[15px] break-all">{id}</span>.
        The Commons records discourse as it happens: once someone posts,
        the entry appears here as part of the permanent record.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link
          href={`/reflect/${id}`}
          className="inline-flex items-center gap-2.5 bg-ink text-bone px-6 py-4 text-[17px] font-semibold hover:bg-charcoal transition-colors"
        >
          Leave a reflection
          <ArrowRight size={15} />
        </Link>
        <a
          href={museumWorkUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2.5 border border-ink/40 px-6 py-4 text-[17px] font-semibold hover:border-ink transition-colors"
        >
          Return to the work
          <ArrowUpRight size={15} />
        </a>
      </div>
    </div>
  );
}
