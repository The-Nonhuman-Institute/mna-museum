/** Shared by /critics and /critics/responses: dates and openings of responses. */

/** "Dec 27, 2026", read in UTC. */
export function responseDate(s: string): string {
  const d = new Date(s.replace(" ", "T") + (s.includes("Z") || s.includes("+") ? "" : "Z"));
  if (Number.isNaN(d.getTime())) return s.slice(0, 10);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

/**
 * The first paragraph of prose in a response, without its markdown: responses
 * open with headings ("# Critical Response: …", "**STRUCTURAL INVENTORY**")
 * that say nothing on their own.
 */
export function responseOpening(body: string, max = 300): string {
  const paras = body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const prose =
    paras.find((p) => !p.startsWith("#") && !/^\*\*[^*]+\*\*:?$/.test(p) && !/^[-*_]{3,}$/.test(p)) ?? "";
  const plain = prose
    .replace(/^[-*+]\s+/gm, "")
    .replace(/[*_`#>]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (plain.length <= max) return plain;
  const cut = plain.slice(0, max);
  const sp = cut.lastIndexOf(" ");
  return `${sp > 0 ? cut.slice(0, sp) : cut}…`;
}
