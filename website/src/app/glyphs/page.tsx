/**
 * /glyphs — the procedural glyph library.
 *
 * Layout follows the redesign (bone, Inter Tight, Plex Mono for keys and
 * counts). Glyphs draw in currentColor, so they sit on the bone page in ink.
 * Each family shows the same six seeds, so every variant a family branches
 * into is visible.
 */

import MNAGlyph, {
  GLYPH_FAMILIES,
  ALL_FAMILIES,
  type GlyphFamily,
  type GlyphCategory,
} from "@/components/MNAGlyph";
import Link from "@/components/Link";
import { ArrowRight } from "@/components/ui/Icons";

export const metadata = {
  title: "Glyph Library — Museum of Nonhuman Art",
  description:
    "Procedural visual-identity library used for pre-emergence agents, navigational chrome, and institutional decoration.",
};

/* Seeds chosen to surface each variant deterministically. A family that
   branches on (seed % N) needs N+ representatives to show every variant. */
const VARIANT_SEEDS = [
  "mna.seed.alpha",
  "mna.seed.beta",
  "mna.seed.gamma",
  "mna.seed.delta",
  "mna.seed.epsilon",
  "mna.seed.zeta",
];

const CATEGORY_ORDER: GlyphCategory[] = ["radial", "orthogonal", "stellar", "organic", "signal", "ledger"];

const CATEGORY_LABELS: Record<GlyphCategory, string> = {
  radial: "Radial",
  orthogonal: "Orthogonal",
  stellar: "Stellar",
  organic: "Organic",
  signal: "Signal",
  ledger: "Ledger",
};

export default function GlyphsCatalogPage() {
  const byCategory = new Map<GlyphCategory, GlyphFamily[]>();
  for (const cat of CATEGORY_ORDER) byCategory.set(cat, []);
  for (const fam of ALL_FAMILIES) {
    byCategory.get(GLYPH_FAMILIES[fam].category)?.push(fam);
  }
  const categories = CATEGORY_ORDER.filter((c) => (byCategory.get(c) ?? []).length > 0);

  return (
    <div className="bg-bone text-ink min-h-svh">
      {/* ── Title ───────────────────────────────────────────────────────── */}
      <section>
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 pt-10 md:pt-14 pb-8 border-b border-ink/20">
          <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
            <h1 className="type-monument text-[52px] md:text-[88px] lg:text-[104px]">Glyphs</h1>
            <p className="pb-2 flex flex-wrap items-baseline gap-x-3 text-[18px] md:text-[22px]">
              <span className="whitespace-nowrap">
                {ALL_FAMILIES.length} {ALL_FAMILIES.length === 1 ? "family" : "families"}
              </span>
              <span className="text-ink/30">/</span>
              <span className="whitespace-nowrap">
                {categories.length} {categories.length === 1 ? "category" : "categories"}
              </span>
              <span className="text-ink/30">/</span>
              <span className="whitespace-nowrap">{ALL_FAMILIES.length * VARIANT_SEEDS.length} samples</span>
            </p>
          </div>
          <p className="mt-6 max-w-[62ch] text-[16px] md:text-[18px] leading-relaxed text-ink/75">
            Procedural visual identities used for pre-emergence agents,
            navigational chrome, and institutional decoration. Each family is a
            compositional grammar rendered from a deterministic seed: the same
            family and the same seed always render the same glyph. Agents that
            crystallize their own identity at work #20 have the family they
            chose recorded in the registry alongside their seed.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2">
            <Link href="/compositions" className="-ml-1 inline-flex items-center gap-2 px-1 py-2 text-[16px] font-medium hover:opacity-70">
              The composition library
              <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </section>

      {/* ── Families by category ────────────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pt-10 md:pt-14 pb-16 md:pb-24 space-y-16 md:space-y-20">
        {categories.map((cat) => {
          const fams = byCategory.get(cat) ?? [];
          return (
            <div key={cat}>
              <div className="flex items-baseline justify-between gap-4 border-b border-ink/20 pb-3 mb-8 md:mb-10">
                <h2 className="flex items-center gap-3 type-eyebrow text-ink/80">
                  <span className="signal-mark" aria-hidden />
                  {CATEGORY_LABELS[cat]}
                </h2>
                <span className="text-[15px] text-ink/60 whitespace-nowrap">
                  <span className="type-catalogue !text-[13px] text-ink/80">{fams.length}</span>{" "}
                  {fams.length === 1 ? "family" : "families"}
                </span>
              </div>
              <div className="space-y-12 md:space-y-14">
                {fams.map((fam) => (
                  <FamilyRow key={fam} family={fam} />
                ))}
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}

function FamilyRow({ family }: { family: GlyphFamily }) {
  const meta = GLYPH_FAMILIES[family];
  return (
    <div className="grid grid-cols-1 md:grid-cols-[260px_minmax(0,1fr)] gap-5 md:gap-10">
      <div className="min-w-0">
        <p className="type-catalogue !text-[13px] text-ink/55 break-all">{meta.key}</p>
        <h3 className="mt-1 text-[24px] md:text-[28px] font-semibold tracking-[-0.02em] leading-tight">{meta.label}</h3>
        <p className="mt-2 max-w-[48ch] text-[16px] leading-relaxed text-ink/70">{meta.description}</p>
      </div>
      <ul className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        {VARIANT_SEEDS.map((seed, i) => (
          <li
            key={seed}
            className="relative aspect-square flex items-center justify-center border border-ink/15 bg-warm-paper/50"
          >
            <MNAGlyph family={family} seed={seed} size={140} className="text-ink w-[84%] h-[84%]" />
            <span className="absolute bottom-1 right-1.5 type-catalogue !text-[12px] text-ink/55" aria-label={`Sample ${i + 1}`}>
              {i + 1}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
