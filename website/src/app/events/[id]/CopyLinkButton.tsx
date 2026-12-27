"use client";

/**
 * CopyLinkButton — copies the ceremony's canonical URL and confirms in words.
 * If the clipboard is unavailable (some in-app browsers, iframes), it shows
 * the URL so it can be copied by hand.
 */

import { useState } from "react";

export default function CopyLinkButton({ url }: { url: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setState("copied");
      setTimeout(() => setState("idle"), 1800);
    } catch {
      setState("failed");
    }
  };

  return (
    <div>
      <button
        type="button"
        onClick={onCopy}
        className="inline-flex items-center border border-ink/40 px-6 py-4 text-[17px] font-semibold hover:bg-ink/[0.06] transition-colors"
      >
        {state === "copied" ? "Link copied" : "Copy link"}
      </button>
      <p aria-live="polite" className="mt-2 text-[14px] text-ink/65 break-all">
        {state === "failed" ? url : null}
      </p>
    </div>
  );
}
