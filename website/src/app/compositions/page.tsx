/**
 * /compositions — the poster-scale composition library.
 *
 * Layout follows the redesign (bone, Inter Tight, Plex Mono for keys and
 * seeds). Each composition paints its own ground (paper or ink, per theme),
 * so the pieces keep their tone on the bone page.
 */

import MNAComposition, {
  COMPOSITIONS,
  ALL_COMPOSITIONS,
  type CompositionTheme,
} from "@/components/MNAComposition";
import Link from "@/components/Link";
import { ArrowRight } from "@/components/ui/Icons";

export const metadata = {
  title: "Composition Library — Museum of Nonhuman Art",
  description:
    "Poster-scale procedural compositions modeled on the brand-board Visual Language pieces. Used for hero placeholders, work-without-render fallbacks, exhibition group covers, OG share cards.",
};

const SAMPLE_SEEDS = ["mna.cmp.alpha", "mna.cmp.beta", "mna.cmp.gamma", "mna.cmp.delta"];

export default function CompositionsCatalog() {
  return (
    <div className="bg-bone text-ink min-h-svh">
      {/* ── Title ───────────────────────────────────────────────────────── */}
      <section>
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 pt-10 md:pt-14 pb-8 border-b border-ink/20">
          <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
            <h1 className="type-monument text-[52px] md:text-[88px] lg:text-[104px]">Compositions</h1>
            <p className="pb-2 flex flex-wrap items-baseline gap-x-3 text-[18px] md:text-[22px]">
              <span className="whitespace-nowrap">
                {ALL_COMPOSITIONS.length} {ALL_COMPOSITIONS.length === 1 ? "theme" : "themes"}
              </span>
              <span className="text-ink/30">/</span>
              <span className="whitespace-nowrap">{ALL_COMPOSITIONS.length * SAMPLE_SEEDS.length} samples</span>
            </p>
          </div>
          <p className="mt-6 max-w-[62ch] text-[16px] md:text-[18px] leading-relaxed text-ink/75">
            Poster-scale procedural compositions modeled on the brand
            board&rsquo;s Visual Language pieces. Each theme is rendered from a
            deterministic seed. A companion to the glyph library: the same
            system at a different scale. Glyphs are dense small marks;
            compositions are atmospheric large pieces with a single dominant
            gesture.
          </p>
          <div className="mt-6">
            <Link href="/glyphs" className="-ml-1 inline-flex items-center gap-2 px-1 py-2 text-[16px] font-medium hover:opacity-70">
              The glyph library
              <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </section>

      {/* ── Themes ──────────────────────────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pt-10 md:pt-14 pb-16 md:pb-24 space-y-16 md:space-y-24">
        {ALL_COMPOSITIONS.map((theme, i) => (
          <ThemeRow key={theme} theme={theme} index={i} />
        ))}
      </section>
    </div>
  );
}

function ThemeRow({ theme, index }: { theme: CompositionTheme; index: number }) {
  const meta = COMPOSITIONS[theme];
  return (
    <div>
      <div className="grid grid-cols-1 md:grid-cols-[280px_minmax(0,1fr)] gap-4 md:gap-12 mb-6 md:mb-8 border-b border-ink/20 pb-6">
        <div className="min-w-0">
          <p className="flex items-baseline gap-x-2 text-[15px]">
            <span className="type-catalogue !text-[13px] text-ink/55">{String(index + 1).padStart(2, "0")}</span>
            <span className="text-ink/30">/</span>
            <span className="type-catalogue !text-[13px] text-ink/55 break-all">{meta.key}</span>
          </p>
          <h2 className="mt-2 text-[32px] md:text-[44px] font-bold tracking-[-0.03em] leading-[1.0]">{meta.label}</h2>
        </div>
        <div className="md:self-end min-w-0">
          <p className="max-w-[60ch] text-[18px] md:text-[21px] font-medium leading-snug">{meta.caption}</p>
          <p className="mt-2 max-w-[62ch] text-[16px] leading-relaxed text-ink/70">{meta.description}</p>
          <p className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[15px] text-ink/60">
            <span className="whitespace-nowrap">{meta.defaultAspect} by default</span>
            <span className="text-ink/30">/</span>
            <span className="whitespace-nowrap">{meta.defaultTone === "dark" ? "ink ground" : "paper ground"}</span>
          </p>
        </div>
      </div>
      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 md:gap-x-5 gap-y-6">
        {SAMPLE_SEEDS.map((seed) => (
          <li key={seed}>
            <figure>
              <div className="overflow-hidden border border-ink/15">
                <MNAComposition theme={theme} seed={seed} showCaption className="block w-full h-auto" />
              </div>
              <figcaption className="mt-2 type-catalogue !text-[13px] text-ink/55 break-all">seed {seed}</figcaption>
            </figure>
          </li>
        ))}
      </ul>
    </div>
  );
}
