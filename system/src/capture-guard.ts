/**
 * Is this page the work, or something standing in front of it?
 *
 * Previews are photographed from the live site. In November 2026 Vercel paused
 * the site for going over its free allowance, and four works were photographed
 * as "This deployment is temporarily paused" — which then sat in /archive as
 * their thumbnails, because a preview is only captured for a work that has
 * none. A photograph of anything but the capture route is refused here, so the
 * work keeps no preview and the next run tries again.
 */

const NOT_THE_WORK = [
  /deployment is temporarily paused/i,
  /deployment has been disabled/i,
  /DEPLOYMENT_PAUSED|DEPLOYMENT_DISABLED|DEPLOYMENT_NOT_FOUND/,
  /this page could not be found/i,
  /application error: a (client|server)-side exception/i,
];

/** Why the page is not fit to photograph, or null when it is. */
export function captureProblem(status: number | null, bodyText: string, hasCaptureTarget: boolean): string | null {
  if (status !== null && status >= 400) return `the site answered HTTP ${status}`;
  const hit = NOT_THE_WORK.find((re) => re.test(bodyText));
  if (hit) return `the site showed "${bodyText.trim().slice(0, 80)}"`;
  if (!hasCaptureTarget) return "the capture route did not render the work";
  return null;
}

type PageLike = {
  evaluate<T>(fn: () => T): Promise<T>;
};

/** Throws when the loaded page is not the work. Call right after page.goto. */
export async function assertCapturable(page: PageLike, response: { status(): number } | null): Promise<void> {
  const { text, target } = await page.evaluate(() => ({
    text: (document.body?.innerText ?? "").slice(0, 2000),
    target: !!document.querySelector("#capture-target"),
  }));
  const problem = captureProblem(response ? response.status() : null, text, target);
  if (problem) throw new Error(`not capturing: ${problem}`);
}
