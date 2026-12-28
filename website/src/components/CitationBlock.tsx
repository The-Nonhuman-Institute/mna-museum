"use client";

/**
 * CitationBlock — collapsed "Cite this" affordance on any citable
 * institutional surface (canon work, charter, standard, agent
 * constitution, press / research document).
 *
 * Pages compute the four formatted strings server-side (via
 * `lib/citations.ts`) and pass them in; this component only renders
 * the tab switcher, the formatted text, the copy button, and the
 * canonical URL. Keeps the institutional voice intact — same border /
 * eyebrow / monospace conventions used elsewhere on the site.
 *
 * Optional multi-variant mode: pass `variants` to let the viewer
 * switch the citable subject — used on /work/[id] to toggle between
 * "the work" and "the provenance record," which produce different
 * authors, URLs, and titles. Single-variant pages (charter, standards)
 * ignore this prop and look identical to before.
 */

import { useState } from "react";
import { CITATION_FORMATS, type CitationFormat } from "@/lib/citations";

export interface CitationVariant {
  /** Stable key — used as the active-state identifier. */
  key: string;
  /** Short label shown in the variant switcher (e.g. "Work" /
   *  "Provenance Record"). Empty string hides the switcher even when
   *  variants is provided. */
  label: string;
  citations: Record<CitationFormat, string>;
  url: string;
}

export interface CitationBlockProps {
  /** The four formatted citations, keyed by format. Ignored when
   *  `variants` is provided. */
  citations?: Record<CitationFormat, string>;
  /** Canonical URL to display under the citation. Ignored when
   *  `variants` is provided. */
  url?: string;
  /** Optional override for the section heading. */
  heading?: string;
  /** Optional multi-variant mode. When provided with length > 1, shows
   *  a small switcher above the format tabs so the viewer can toggle
   *  between citable subjects (e.g. work vs. provenance record). The
   *  first variant is the default selection. */
  variants?: CitationVariant[];
  /** "dark" (default) for Void/ink surfaces; "light" for bone pages. */
  tone?: "dark" | "light";
}

const TONES = {
  dark: {
    section: "border-mna-white/15",
    heading: "text-mna-white",
    tabOn: "bg-mna-white text-ink",
    tabOff: "text-mna-white/65 hover:text-mna-white hover:bg-mna-white/[0.08]",
    pre: "text-mna-white/85 bg-mna-white/[0.04] border-mna-white/10",
    url: "text-mna-white/55 hover:text-mna-white/85",
    copyOn: "bg-mna-white text-ink",
    copyOff: "border border-mna-white/30 text-mna-white hover:bg-mna-white hover:text-ink",
  },
  light: {
    section: "border-ink/20",
    heading: "text-ink",
    tabOn: "bg-ink text-bone",
    tabOff: "text-ink/65 hover:text-ink hover:bg-ink/[0.06]",
    pre: "text-ink/85 bg-ink/[0.03] border-ink/15",
    url: "text-ink/60 hover:text-ink",
    copyOn: "bg-ink text-bone",
    copyOff: "border border-ink/30 text-ink hover:bg-ink hover:text-bone",
  },
} as const;

export default function CitationBlock({
  citations,
  url,
  heading = "Cite this",
  variants,
  tone = "dark",
}: CitationBlockProps) {
  const t = TONES[tone];
  // Normalize to variants internally — single-variant pages just have
  // one entry constructed from the citations/url props.
  const variantList: CitationVariant[] =
    variants && variants.length > 0
      ? variants
      : [
          {
            key: "_default",
            label: "",
            citations: citations ?? ({} as Record<CitationFormat, string>),
            url: url ?? "",
          },
        ];

  const [activeVariantKey, setActiveVariantKey] = useState<string>(
    variantList[0].key,
  );
  const [active, setActive] = useState<CitationFormat>("APA");
  const [copied, setCopied] = useState(false);

  const currentVariant =
    variantList.find((v) => v.key === activeVariantKey) ?? variantList[0];
  const showVariantSwitcher =
    variantList.length > 1 && variantList.every((v) => v.label);

  function onCopy() {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    navigator.clipboard
      .writeText(currentVariant.citations[active])
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      })
      .catch(() => {
        // ignored — fall back to manual copy of selected text
      });
  }

  const displayUrl = currentVariant.url.replace(/^https?:\/\//, "");

  const tab = (on: boolean) =>
    `px-3 py-2 text-[14px] font-medium transition-colors ${
      on ? t.tabOn : t.tabOff
    }`;

  return (
    <section className={`border-t ${t.section} pt-10 mt-14`}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 mb-5">
        <h2 className={`text-[24px] md:text-[28px] ${t.heading}`}>{heading}</h2>
        {showVariantSwitcher ? (
          <div role="group" aria-label="What to cite" className="flex flex-wrap gap-1">
            {variantList.map((v) => {
              const isActive = currentVariant.key === v.key;
              return (
                <button
                  key={v.key}
                  type="button"
                  onClick={() => setActiveVariantKey(v.key)}
                  aria-pressed={isActive}
                  className={tab(isActive)}
                >
                  {v.label}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      <div role="group" aria-label="Citation format" className="flex flex-wrap gap-1 mb-4">
        {CITATION_FORMATS.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setActive(f)}
            aria-pressed={active === f}
            className={tab(active === f)}
          >
            {f}
          </button>
        ))}
      </div>

      {/* Monospace for BibTeX legibility */}
      <pre
        className={`text-[13px] leading-[1.7] font-mono whitespace-pre-wrap break-words p-4 md:p-5 border ${t.pre}`}
        aria-label={`${active} citation`}
      >
        {currentVariant.citations[active]}
      </pre>

      <div className="flex flex-wrap items-center justify-between gap-4 mt-4">
        <a
          href={currentVariant.url}
          className={`min-w-0 font-mono text-[12px] transition-colors break-all ${t.url}`}
        >
          {displayUrl}
        </a>
        <button
          type="button"
          onClick={onCopy}
          className={`px-4 py-2.5 text-[15px] font-medium transition-colors ${
            copied ? t.copyOn : t.copyOff
          }`}
        >
          {copied ? "Copied" : "Copy citation"}
        </button>
      </div>
    </section>
  );
}
