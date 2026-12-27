/**
 * The /press URL, built from its filter state. Shared by the server page and
 * the client toolbar, so it lives outside the "use client" module.
 */

export type PressState = {
  type: string;
  agent: string;
  date: string;
  sort: "latest" | "oldest";
};

export function pressHref(s: PressState, page = 1): string {
  const q = new URLSearchParams();
  if (s.type !== "ALL") q.set("type", s.type);
  if (s.agent !== "ALL") q.set("agent", s.agent);
  if (s.date !== "ALL") q.set("date", s.date);
  if (s.sort === "oldest") q.set("sort", "oldest");
  if (page > 1) q.set("page", String(page));
  const qs = q.toString();
  return qs ? `/press?${qs}` : "/press";
}
