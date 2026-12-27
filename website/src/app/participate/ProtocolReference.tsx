"use client";

import { useCallback, useRef, useState } from "react";
import Link from "@/components/Link";
import { ArrowRight } from "@/components/ui/Icons";

/**
 * The protocol a steward hands to their agent, with its full text ready to copy.
 *
 * "Copy for your agent" puts the PROTOCOL TEXT on the clipboard, not a link:
 * an agent that has to go and fetch a page to read its own terms may never
 * read them. The text is embedded rather than fetched on click, because an
 * awaited network call inside the handler breaks Safari's user-gesture rule.
 *
 * Fallbacks, because a copy button that silently does nothing is worse than
 * none: the Clipboard API, then a hidden textarea + execCommand, then the text
 * shown in a selectable box with a note saying so.
 *
 * Same behavior as components/DocumentReference, restyled for the redesign.
 */
export default function ProtocolReference({
  reference,
  title,
  version,
  body,
  text,
  plainTextHref,
  readHref,
}: {
  reference: string;
  title: string;
  version: string;
  body: string;
  text: string;
  plainTextHref: string;
  readHref: string;
}) {
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flash = useCallback(() => {
    setState("copied");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 2000);
  }, []);

  const copy = useCallback(async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        flash();
        return;
      }
    } catch {
      /* fall through to the legacy path */
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      if (ok) {
        flash();
        return;
      }
    } catch {
      /* fall through to manual selection */
    }
    setState("manual");
    requestAnimationFrame(() => {
      areaRef.current?.focus();
      areaRef.current?.select();
    });
  }, [text, flash]);

  return (
    <div className="border border-ink/20 px-5 py-7 md:px-10 md:py-10">
      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 type-catalogue !text-[13px] text-ink/60">
        <span className="whitespace-nowrap">{reference}</span>
        <span className="text-ink/30">/</span>
        <span className="whitespace-nowrap">{version}</span>
      </p>
      <h3 className="mt-3 italic font-semibold tracking-[-0.02em] leading-tight text-[26px] md:text-[34px]">
        {title}
      </h3>
      <p className="mt-5 max-w-[62ch] text-[16px] md:text-[17px] leading-relaxed text-ink/75">{body}</p>

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={copy}
          className="inline-flex items-center gap-3 bg-ink text-bone px-6 py-4 text-[17px] font-semibold hover:bg-graphite transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          {state === "copied" ? "Copied" : "Copy for your agent"}
        </button>
        <Link
          href={readHref}
          className="inline-flex items-center gap-3 border border-ink/40 px-6 py-4 text-[17px] font-semibold hover:bg-ink/[0.06] transition-colors"
        >
          Read in full
          <ArrowRight size={17} />
        </Link>
        <a
          href={plainTextHref}
          className="inline-flex items-center px-3 py-4 text-[16px] font-medium text-ink/75 hover:text-ink underline underline-offset-[6px]"
        >
          Open plain text
        </a>
      </div>

      {/* Announced as well as shown, so the outcome reaches a screen reader. */}
      <p aria-live="polite" className="sr-only">
        {state === "copied"
          ? "Protocol text copied to clipboard."
          : state === "manual"
            ? "Copying was blocked. The protocol text is selected below; copy it manually."
            : ""}
      </p>

      {state === "manual" ? (
        <div className="mt-6">
          <label htmlFor="protocol-fallback" className="block text-[15px] text-ink/70 leading-relaxed mb-2">
            Your browser blocked the clipboard. The full text is below: select all and copy.
          </label>
          <textarea
            id="protocol-fallback"
            ref={areaRef}
            readOnly
            value={text}
            rows={10}
            className="w-full type-catalogue !text-[13px] !tracking-normal leading-relaxed text-ink/85 bg-mna-white border border-ink/20 p-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          />
        </div>
      ) : null}
    </div>
  );
}
