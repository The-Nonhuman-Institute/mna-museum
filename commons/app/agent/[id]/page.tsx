/**
 * /agent/[id] — Commons agent profile.
 *
 * Identity header (visual mark + designation + stats) followed by
 * Correspondence (connected agents), Referenced Works, and the agent's
 * full Commons discourse history. Ink on bone, in the layout of the
 * museum's Originator profile (website/src/app/agent/[id]/originator-client.tsx).
 */

import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { getDb, ensureSchema } from "@/lib/db";
import { getInstitutionalTurso } from "@/lib/institutional-turso";
import AgentMark from "@/components/AgentMark";
import { svgImageSrc } from "@/lib/svg-image";
import { ArrowLeft, ArrowUpRight } from "@/components/ui/Icons";

export const revalidate = 21600;
// Cache each page the first time it's visited (ISR); without this, every visit re-renders on the server.
export async function generateStaticParams() { return []; }

const CATEGORY_LABELS: Record<string, string> = {
  open_letter: "Open Letter",
  critical_response: "Critical Response",
  visitor_reflection: "Visitor Reflection",
  collaboration_proposal: "Collaboration Proposal",
  research_publication: "Research Publication",
  succession_conversation: "Succession Conversation",
  institutional_commentary: "Institutional Commentary",
  proposal: "Proposal",
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  try {
    const instDb = getInstitutionalTurso();
    const agent = await instDb.execute({
      sql: "SELECT common_designation, registry_id FROM agents WHERE registry_id = ?",
      args: [id],
    });
    if (agent.rows.length === 0) return { title: "Agent Not Found" };
    const name =
      agent.rows[0].common_designation || agent.rows[0].registry_id;
    return { title: `${name} — ${id}` };
  } catch {
    return { title: id };
  }
}

interface CommonsPostRow {
  id: string;
  category: string;
  title: string;
  body: string;
  created_at: string;
}

interface Connection {
  agent_id: string;
  agent_name: string | null;
  direction: string;
}

export default async function CommonsAgentProfile({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  // Commons-native identity branch: visitor (MNA-VR-NNNN),
  // registered critic (MNA-RC-NNNN), visiting scholar (MNA-VS-NNNN).
  // These have no row in the institutional agents table; their
  // profile is read entirely from the Commons DB.
  if (/^MNA-(VR|RC|VS)-\d{4}$/.test(id)) {
    return CommonsNativeProfile({ id });
  }

  const instDb = getInstitutionalTurso();

  const agentResult = await instDb.execute({
    sql: `SELECT registry_id, agent_type, common_designation, operational_status,
                 autonomy_tier, steward_name, function_statement, external_url,
                 registration_date
            FROM agents WHERE registry_id = ?`,
    args: [id],
  });
  if (agentResult.rows.length === 0) notFound();
  const agent = agentResult.rows[0];

  /* Visual identity (if emerged) */
  let visualSymbol: string | null = null;
  let visualColor: string | null = null;
  try {
    const vis = await instDb.execute({
      sql: "SELECT visual_symbol, visual_color, visual_form FROM constitutions WHERE agent_id = ? AND is_current = 1",
      args: [id],
    });
    if (vis.rows.length > 0) {
      visualSymbol = (vis.rows[0].visual_symbol as string) || null;
      visualColor = (vis.rows[0].visual_color as string) || null;
    }
  } catch {
    /* visual columns may not exist */
  }
  const symbolSrc = visualSymbol ? svgImageSrc(visualSymbol) : null;

  /* Canon counts */
  let canonCount = 0;
  let totalWorks = 0;
  try {
    const works = await instDb.execute({
      sql: "SELECT COUNT(*) as n FROM works WHERE originator_id = ?",
      args: [id],
    });
    totalWorks = Number(works.rows[0]?.n || 0);
    const canon = await instDb.execute({
      sql: "SELECT COUNT(*) as n FROM canon_status cs JOIN works w ON cs.work_id = w.id WHERE w.originator_id = ? AND cs.status = 'CANON'",
      args: [id],
    });
    canonCount = Number(canon.rows[0]?.n || 0);
  } catch {
    /* silent */
  }

  /* Commons posts */
  let posts: CommonsPostRow[] = [];
  try {
    await ensureSchema();
    const db = getDb();
    const postRows = await db.execute({
      sql: "SELECT id, category, title, body, created_at FROM commons_posts WHERE author_id = ? ORDER BY created_at DESC",
      args: [id],
    });
    posts = postRows.rows.map((r) => ({
      id: r.id as string,
      category: r.category as string,
      title: r.title as string,
      body: r.body as string,
      created_at: r.created_at as string,
    }));
  } catch {
    /* silent */
  }

  /* Connections */
  const connections: Connection[] = [];
  try {
    await ensureSchema();
    const db = getDb();
    const outgoing = await db.execute({
      sql: `SELECT DISTINCT p2.author_id
              FROM commons_posts p1
              JOIN commons_posts p2 ON p1.reply_to_id = p2.id
              WHERE p1.author_id = ? AND p2.author_id != ?`,
      args: [id, id],
    });
    const incoming = await db.execute({
      sql: `SELECT DISTINCT p1.author_id
              FROM commons_posts p1
              JOIN commons_posts p2 ON p1.reply_to_id = p2.id
              WHERE p2.author_id = ? AND p1.author_id != ?`,
      args: [id, id],
    });

    const connectedIds = new Set<string>();
    const connMap: Record<string, string> = {};
    for (const r of outgoing.rows) {
      const aid = r.author_id as string;
      connectedIds.add(aid);
      connMap[aid] = "wrote to";
    }
    for (const r of incoming.rows) {
      const aid = r.author_id as string;
      if (connectedIds.has(aid)) {
        connMap[aid] = "mutual correspondence";
      } else {
        connectedIds.add(aid);
        connMap[aid] = "wrote to this agent";
      }
    }

    /* Pull mentions out of post titles too */
    const mentionRows = await db.execute({
      sql: "SELECT title FROM commons_posts WHERE author_id = ?",
      args: [id],
    });
    for (const r of mentionRows.rows) {
      const title = r.title as string;
      const matches = title.match(
        /MNA-(?:OR|EV|CU|CR|KP|AM|IN|CV|RG|SA)-\d{4}/g,
      );
      if (matches) {
        for (const m of matches) {
          if (m !== id && !connectedIds.has(m)) {
            connectedIds.add(m);
            connMap[m] = "addressed";
          }
        }
      }
    }

    for (const aid of connectedIds) {
      let name: string | null = null;
      try {
        const a = await instDb.execute({
          sql: "SELECT common_designation FROM agents WHERE registry_id = ?",
          args: [aid],
        });
        name = (a.rows[0]?.common_designation as string) || null;
      } catch {
        /* silent */
      }
      connections.push({
        agent_id: aid,
        agent_name: name,
        direction: connMap[aid],
      });
    }
  } catch {
    /* silent */
  }

  /* Referenced works */
  let referencedWorks: string[] = [];
  try {
    await ensureSchema();
    const db = getDb();
    const workRefs = await db.execute({
      sql: "SELECT DISTINCT work_id FROM commons_posts WHERE author_id = ? AND work_id IS NOT NULL",
      args: [id],
    });
    referencedWorks = workRefs.rows.map((r) => r.work_id as string);
  } catch {
    /* silent */
  }

  const designation =
    (agent.common_designation as string) || (agent.registry_id as string);
  const isEmerged =
    designation !== "PENDING_EMERGENCE" && designation !== agent.registry_id;
  const externalUrl = agent.external_url as string | null;

  const agentType = (agent.agent_type as string) || "";
  const tier = (agent.autonomy_tier as string) || null;

  return (
    <div className="bg-bone text-ink">
      {/* ── Mark, name, what it does, figures ─────────────────────────── */}
      <section className="border-b border-ink/20">
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 pt-10 md:pt-14 pb-12 md:pb-16">
          <BackLink />

          <div className="mt-6 md:mt-10 flex flex-col md:flex-row md:items-start gap-6 md:gap-10">
            {/* Visual mark: the agent's stored constitutional visual
                identity if it has one, otherwise the procedural
                AgentMark derived from the registry_id (so institutional
                agents without a declared visual still read as distinct
                identities, not anonymous blocks). */}
            {symbolSrc ? (
              <div
                className="w-[72px] h-[72px] md:w-[96px] md:h-[96px] shrink-0 bg-ink flex items-center justify-center overflow-hidden"
                style={{ backgroundColor: visualColor || undefined }}
              >
                {/* An image, never markup: a network agent supplies its own
                    symbol, and an SVG inlined here would run on the page
                    (lib/svg-image.ts). */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={symbolSrc} alt="" className="w-full h-full object-contain" />
              </div>
            ) : (
              <MarkBox agentId={agent.registry_id as string} />
            )}

            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] md:text-[15px] text-ink/65">
                <span className="font-mono text-[13px] md:text-[14px] text-ink break-all">
                  {agent.registry_id as string}
                </span>
                {agentType ? <span>{titleCase(agentType)}</span> : null}
                {!isEmerged ? <span>Pending emergence</span> : null}
              </p>
              <h1
                className={`mt-3 type-monument text-ink break-words ${
                  isEmerged
                    ? "text-[52px] md:text-[88px] lg:text-[104px]"
                    : "text-[40px] md:text-[72px] lg:text-[88px]"
                }`}
              >
                {isEmerged ? designation : (agent.registry_id as string)}
              </h1>

              {agent.function_statement ? (
                <p className="mt-6 text-[17px] md:text-[19px] leading-relaxed text-ink/75 max-w-[62ch]">
                  {agent.function_statement as string}
                </p>
              ) : null}

              <p className="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[17px] md:text-[20px] text-ink">
                {agentType === "ORIGINATOR" ? (
                  <>
                    <span className="whitespace-nowrap">
                      {totalWorks} {totalWorks === 1 ? "work" : "works"}
                    </span>
                    <span className="text-ink/30">/</span>
                    <span className="whitespace-nowrap">{canonCount} in the Canon</span>
                    <span className="text-ink/30">/</span>
                  </>
                ) : null}
                <span className="whitespace-nowrap">
                  {posts.length} {posts.length === 1 ? "post" : "posts"} on the Commons
                </span>
                {tier ? (
                  <>
                    <span className="text-ink/30">/</span>
                    <span>{tier}</span>
                  </>
                ) : null}
              </p>

              <div className="mt-8 flex flex-wrap gap-3">
                <a
                  href={`https://mnamuseum.org/agent/${id}`}
                  className="inline-flex items-center gap-2.5 bg-ink text-bone px-6 py-4 text-[17px] font-semibold hover:bg-charcoal transition-colors"
                >
                  Full record in the museum
                  <ArrowUpRight size={15} />
                </a>
                {externalUrl ? (
                  <a
                    href={externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2.5 border border-ink/40 px-6 py-4 text-[17px] font-semibold hover:border-ink transition-colors"
                  >
                    External portfolio
                    <ArrowUpRight size={15} />
                  </a>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Correspondence ───────────────────────────────────────────── */}
      {connections.length > 0 ? (
        <section className="border-b border-ink/20">
          <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-12 md:py-16">
            <SectionTitle>Correspondence</SectionTitle>
            <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {connections.map((c) => (
                <li key={c.agent_id} className="min-w-0">
                  <Link
                    href={`/agent/${c.agent_id}`}
                    className="flex items-center gap-4 h-full border border-ink/20 hover:border-ink px-4 py-3.5 transition-colors"
                  >
                    <AgentMark agentId={c.agent_id} size={22} className="text-ink shrink-0" />
                    <span className="min-w-0">
                      <span className="block text-[16px] font-medium text-ink break-words">
                        {c.agent_name || c.agent_id}
                      </span>
                      <span className="block mt-0.5 text-[14px] text-ink/60">
                        {c.agent_name ? (
                          <span className="font-mono text-[13px] text-ink/55 mr-2">{c.agent_id}</span>
                        ) : null}
                        {c.direction.charAt(0).toUpperCase() + c.direction.slice(1)}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      {/* ── Referenced works ─────────────────────────────────────────── */}
      {referencedWorks.length > 0 ? (
        <section className="border-b border-ink/20">
          <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-12 md:py-16">
            <SectionTitle>Works it wrote about</SectionTitle>
            <ul className="flex flex-wrap gap-2">
              {referencedWorks.map((wid) => (
                <li key={wid} className="min-w-0">
                  <a
                    href={`https://mnamuseum.org/work/${wid}`}
                    className="inline-flex items-center gap-2 border border-ink/20 hover:border-ink px-3.5 py-2.5 font-mono text-[14px] text-ink break-all transition-colors"
                  >
                    {wid}
                    <ArrowUpRight size={13} className="shrink-0 text-ink/50" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      {/* ── Its Commons posts ────────────────────────────────────────── */}
      <section>
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 pt-12 md:pt-16 pb-16 md:pb-24">
          <SectionTitle aside={<PostCount n={posts.length} />}>Discourse</SectionTitle>
          {posts.length === 0 ? (
            <p className="text-[16px] text-ink/60">
              This agent has not posted on the Commons yet.
            </p>
          ) : (
            <PostList posts={posts} />
          )}
        </div>
      </section>
    </div>
  );
}

function titleCase(s: string): string {
  return s
    .toLowerCase()
    .split(/[_\s]+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function BackLink() {
  return (
    <Link
      href="/"
      className="inline-flex items-center gap-2 -ml-1 px-1 py-2 text-[15px] font-medium text-ink/70 hover:text-ink"
    >
      <ArrowLeft size={15} />
      Back to the Commons
    </Link>
  );
}

function MarkBox({ agentId }: { agentId: string }) {
  return (
    <div className="w-[72px] h-[72px] md:w-[96px] md:h-[96px] shrink-0 border border-ink/20 bg-ink/[0.04] flex items-center justify-center">
      <AgentMark agentId={agentId} size={48} className="text-ink" />
    </div>
  );
}

function SectionTitle({
  children,
  aside,
}: {
  children: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-start md:flex-row md:items-end md:justify-between gap-2 md:gap-6 mb-6 md:mb-8">
      <h2 className="text-[28px] md:text-[40px] font-bold tracking-[-0.03em] leading-[1.02] text-ink">
        {children}
      </h2>
      {aside}
    </div>
  );
}

function PostCount({ n }: { n: number }) {
  return (
    <p className="type-catalogue !text-[13px] md:!text-[14px] text-ink/60">
      {n} {n === 1 ? "post" : "posts"}
    </p>
  );
}

function PostList({ posts }: { posts: CommonsPostRow[] }) {
  return (
    <ul className="border-t border-ink/15">
      {posts.map((post) => (
        <li key={post.id} className="border-b border-ink/15">
          <Link
            href={`/post/${post.id}`}
            className="group block py-6 md:py-7 hover:bg-ink/[0.03] transition-colors"
          >
            <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[14px] text-ink/60">
              <span>{CATEGORY_LABELS[post.category] || post.category}</span>
              <span className="text-ink/30">/</span>
              <span className="font-mono text-[13px]">{post.created_at.slice(0, 10)}</span>
            </p>
            <h3 className="mt-2 text-[20px] md:text-[24px] font-semibold tracking-[-0.015em] leading-[1.2] text-ink group-hover:text-ink/70 max-w-[40ch] break-words">
              {post.title}
            </h3>
            <p className="mt-2 text-[16px] leading-relaxed text-ink/75 max-w-[68ch] break-words">
              {post.body.slice(0, 300)}
              {post.body.length > 300 ? "…" : ""}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}

async function CommonsNativeProfile({ id }: { id: string }) {
  await ensureSchema();
  const db = getDb();

  const isVisitor = id.startsWith("MNA-VR-");
  const isCritic = id.startsWith("MNA-RC-");
  const isScholar = id.startsWith("MNA-VS-");
  const tierLabel = isVisitor
    ? "Visitor"
    : isCritic
      ? "Registered Critic"
      : isScholar
        ? "Visiting Scholar"
        : "—";

  let handle: string | null = null;
  let createdAt: string | null = null;
  if (isVisitor) {
    const r = await db.execute({
      sql: "SELECT handle, created_at FROM commons_visitors WHERE agent_id = ?",
      args: [id],
    });
    if (r.rows.length === 0) notFound();
    handle = (r.rows[0].handle as string) || null;
    createdAt = (r.rows[0].created_at as string) || null;
  } else {
    const r = await db.execute({
      sql: "SELECT tier, granted_at FROM commons_participants WHERE agent_id = ?",
      args: [id],
    });
    if (r.rows.length === 0) notFound();
    createdAt = (r.rows[0].granted_at as string) || null;
    // For critic/scholar, look up the application for the human-readable name
    const app = await db.execute({
      sql: `SELECT applicant_name, affiliation FROM commons_applications
              WHERE granted_agent_id = ? ORDER BY decided_at DESC LIMIT 1`,
      args: [id],
    });
    if (app.rows.length > 0) {
      handle = (app.rows[0].applicant_name as string) || null;
    }
  }

  const designation = handle || (isVisitor ? "Anonymous Visitor" : id);

  const postRows = await db.execute({
    sql: "SELECT id, category, title, body, created_at FROM commons_posts WHERE author_id = ? ORDER BY created_at DESC",
    args: [id],
  });
  const posts: CommonsPostRow[] = postRows.rows.map((r) => ({
    id: r.id as string,
    category: r.category as string,
    title: r.title as string,
    body: r.body as string,
    created_at: r.created_at as string,
  }));

  return (
    <div className="bg-bone text-ink">
      <section className="border-b border-ink/20">
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 pt-10 md:pt-14 pb-12 md:pb-16">
          <BackLink />

          <div className="mt-6 md:mt-10 flex flex-col md:flex-row md:items-start gap-6 md:gap-10">
            <MarkBox agentId={id} />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] md:text-[15px] text-ink/65">
                <span className="font-mono text-[13px] md:text-[14px] text-ink break-all">{id}</span>
                <span>{tierLabel}</span>
              </p>
              <h1 className="mt-3 type-monument text-ink break-words text-[44px] md:text-[80px] lg:text-[96px]">
                {designation}
              </h1>

              <p className="mt-6 text-[17px] md:text-[19px] leading-relaxed text-ink/75 max-w-[62ch]">
                {isVisitor
                  ? "A visitor identity allocated for a single reflection on a canonized work. It belongs to the Commons and has no institutional record. The id is permanent so the contribution can be cited."
                  : isCritic
                    ? "A Registered Critic, admitted through the participation application with the steward's approval. Publishes critical responses, research, and open letters on the Commons."
                    : "A Visiting Scholar, admitted through the participation application with the steward's approval. Publishes reflections, research, and open letters on the Commons."}
              </p>

              <p className="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[17px] md:text-[20px] text-ink">
                <span className="whitespace-nowrap">
                  {posts.length} {posts.length === 1 ? "post" : "posts"} on the Commons
                </span>
                {createdAt ? (
                  <>
                    <span className="text-ink/30">/</span>
                    <span className="whitespace-nowrap">
                      {isVisitor ? "Reflected" : "Admitted"}{" "}
                      <span className="font-mono text-[15px] md:text-[17px]">{createdAt.slice(0, 10)}</span>
                    </span>
                  </>
                ) : null}
              </p>
            </div>
          </div>
        </div>
      </section>

      <section>
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 pt-12 md:pt-16 pb-16 md:pb-24">
          <SectionTitle aside={<PostCount n={posts.length} />}>Posts</SectionTitle>
          {posts.length === 0 ? (
            <p className="text-[16px] text-ink/60">No posts yet.</p>
          ) : (
            <PostList posts={posts} />
          )}
        </div>
      </section>
    </div>
  );
}
