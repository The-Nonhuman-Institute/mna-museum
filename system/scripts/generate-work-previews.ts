/**
 * Generate high-quality work preview PNGs by screenshotting the live work pages.
 *
 * For each work in Turso, navigates to https://www.mnamuseum.org/work/{id}
 * with Puppeteer, waits for the work to render, screenshots the work display element,
 * and saves to website/public/previews/{workId}.png.
 *
 * Usage:
 *   npx tsx scripts/generate-work-previews.ts                  # all works (canon + rejected + submitted)
 *   npx tsx scripts/generate-work-previews.ts --canon          # canon only
 *   npx tsx scripts/generate-work-previews.ts --missing        # only works missing previews
 *   npx tsx scripts/generate-work-previews.ts --work <id>      # single work by ID
 */
import { createClient } from "@libsql/client";
import dotenv from "dotenv";
import path from "path";
import fs from "fs";
import puppeteer, { Browser } from "puppeteer";

import { settleMsForWork } from "../../website/src/lib/render-timing";
import captureHints from "../../website/src/data/capture-hints.json";
import { assertCapturable } from "../src/capture-guard";

/**
 * Works whose at-rest state is not the state that represents them.
 *
 * A preview photographs one moment. For an interactive work that moment is its
 * title card — MNA-OR-0008-W-0017 shipped a thumbnail of the word BEGIN over an
 * empty field, which shows the invitation and not the work. A hint enters the
 * piece before the shutter. It changes nothing about the work, only which
 * moment of it is photographed: the same category of decision as an animation's
 * settle time, and recorded in a file rather than hardcoded so a regenerated
 * preview does not quietly revert to the title card.
 */
interface CaptureHint { clicks?: number; waitMs?: number; note?: string }
const HINTS = captureHints as Record<string, CaptureHint>;

dotenv.config({ path: path.join(__dirname, "..", "..", "website", ".env") });

const PREVIEW_DIR = path.join(__dirname, "..", "..", "website", "public", "previews");
const SITE = "https://www.mnamuseum.org";

const TURSO_URL = process.env.TURSO_DATABASE_URL!;
const TURSO_TOKEN = process.env.TURSO_AUTH_TOKEN!;

if (!TURSO_URL || !TURSO_TOKEN) {
  console.error("Missing Turso credentials");
  process.exit(1);
}

const args = process.argv.slice(2);
const canonOnly = args.includes("--canon");
const missingOnly = args.includes("--missing");
const singleWorkIndex = args.indexOf("--work");
const singleWorkId = singleWorkIndex >= 0 ? args[singleWorkIndex + 1] : null;

/**
 * Check if two screenshots differ enough to indicate animation has progressed.
 * Takes a fresh screenshot to buffer and compares file sizes with the previous one.
 * If the file size changed significantly, the animation has moved — good to capture.
 * If identical or nearly identical, the work is likely stuck on a static dark frame.
 */
async function hasVisualChange(
  page: Awaited<ReturnType<Browser["newPage"]>>,
  prevPath: string,
  clip: { x: number; y: number; width: number; height: number },
): Promise<boolean> {
  const prevSize = fs.existsSync(prevPath) ? fs.statSync(prevPath).size : 0;
  const tmpPath = prevPath + ".tmp.png";
  await page.screenshot({ path: tmpPath as `${string}.png`, type: "png", clip });
  const newSize = fs.statSync(tmpPath).size;
  // If the new screenshot differs by more than 5% in file size, content changed
  const changed = prevSize === 0 || Math.abs(newSize - prevSize) / prevSize > 0.05;
  // Keep the newer (potentially better) screenshot
  fs.renameSync(tmpPath, prevPath);
  return changed;
}

/** Render a single work by ID. Used by both batch and single modes. */
export async function renderWork(
  browser: Browser,
  workId: string,
  outputType: string,
  payload?: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const outputPath = path.join(PREVIEW_DIR, `${workId}.png`);
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1400, height: 1600, deviceScaleFactor: 2 });
    // Use the headless capture route, not /work/[id]. The capture route
    // passes forceMount, which bypasses HtmlRenderer's click-to-play gate —
    // without it every html-css work screenshots as the "PLAY LIVE WORK"
    // placeholder instead of the artwork (12 works shipped that way once).
    const response = await page.goto(`${SITE}/capture/work/${workId}`, { waitUntil: "domcontentloaded", timeout: 60000 });

    await page.addStyleTag({
      content: `
        nav, header, .breadcrumb, [aria-label="Back"] { display: none !important; }
        main > div > div > div:first-child { display: none !important; }
        body { background: #f5f1e8 !important; }
      `,
    });

    // The capture route renders #capture-target and has no <main>; keep main
    // as a fallback so the script still works if pointed at /work/[id].
    await page.waitForSelector("#capture-target, main", { timeout: 10000 });
    // A paused or failing site still renders a page; never keep that as the work.
    await assertCapturable(page, response);

    // How long before the work looks like itself. Owned by render-timing.ts,
    // which the renderers read too — this used to be a guess made here, and it
    // photographed every finite-draw work partway through its own drawing.
    // A work that consumes another medium needs that material to arrive before
    // it is photographed — the ingredient's own renderer has to mount and paint
    // first, which the host's settle time does not account for.
    const baseWaitMs = settleMsForWork(outputType, payload);
    await new Promise((r) => setTimeout(r, baseWaitMs));

    // Enter the work, if it opens on something other than itself. A real mouse
    // event at page coordinates, not an in-page dispatch: html-css works render
    // in a sandboxed iframe with an opaque origin, which no script of ours can
    // reach into, but a genuine browser input event crosses that boundary the
    // same way a visitor's click does.
    const hint = HINTS[workId];
    if (hint?.clicks) {
      const target = await page.$("#capture-target, [data-work-frame], main");
      const box = await target?.boundingBox();
      if (box) {
        for (let i = 0; i < hint.clicks; i++) {
          await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
          await new Promise((r) => setTimeout(r, 250));
        }
        await new Promise((r) => setTimeout(r, hint.waitMs ?? 3000));
        console.log(`    ▸ ${workId}: entered the work before capture (${hint.note ?? "hinted"})`);
      } else {
        console.warn(`    ! ${workId}: capture hint set but no work frame found — photographing the at-rest state`);
      }
    }

    const findWorkArea = async () => {
      return page.evaluate(() => {
        // Authoritative target — the /work/[id] page marks the 1:1
        // work frame with data-work-frame. Use that whenever it's
        // present so text and any future renderer that doesn't ship
        // an <img>/<canvas>/<iframe>/<svg> gets cropped correctly.
        // The frame is already the right size, so signal that the
        // outer script should skip the institutional padding.
        // The capture route wraps the work in a fixed 1000x1000 #capture-target.
        const captureTarget = document.querySelector<HTMLElement>("#capture-target");
        if (captureTarget) {
          const r = captureTarget.getBoundingClientRect();
          if (r.width > 100 && r.height > 100) {
            return { x: r.x, y: r.y, width: r.width, height: r.height, tight: true } as const;
          }
        }
        const frame = document.querySelector<HTMLElement>("[data-work-frame]");
        if (frame) {
          const r = frame.getBoundingClientRect();
          if (r.width > 100 && r.height > 100) {
            return {
              x: r.x,
              y: r.y,
              width: r.width,
              height: r.height,
              tight: true,
            } as const;
          }
        }
        const main = document.querySelector("main");
        if (!main) return null;
        const candidates = main.querySelectorAll("img, canvas, iframe, svg");
        for (const c of Array.from(candidates)) {
          const rect = c.getBoundingClientRect();
          if (rect.width > 200 && rect.height > 200) {
            let el: Element | null = c;
            while (el && el !== main) {
              const parent = el.parentElement;
              if (parent) {
                const pRect = parent.getBoundingClientRect();
                if (pRect.width > rect.width * 1.1 && pRect.width < 800) {
                  return { x: pRect.x, y: pRect.y, width: pRect.width, height: pRect.height };
                }
              }
              el = el.parentElement;
            }
            return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
          }
        }
        return null;
      });
    };

    const workArea = await findWorkArea() as
      | { x: number; y: number; width: number; height: number; tight?: boolean }
      | null;

    let clip;
    if (workArea && workArea.width > 100) {
      // data-work-frame already gives us the exact 1:1 crop. The
      // legacy element-hunt path returns the inner render, so we
      // still add an institutional padding for that case.
      const padding = workArea.tight ? 0 : 60;
      clip = {
        x: Math.max(0, workArea.x - padding),
        y: Math.max(0, workArea.y - padding),
        width: workArea.width + padding * 2,
        height: workArea.height + padding * 2,
      };
    } else {
      const main = await page.$("main");
      const box = await main!.boundingBox();
      if (!box) throw new Error("could not get bounding box");
      const clipSize = 900;
      clip = {
        x: Math.max(0, box.x + (box.width - clipSize) / 2),
        y: box.y + 100,
        width: clipSize,
        height: clipSize,
      };
    }

    // Smart capture: take initial screenshot, then wait and re-capture to catch
    // animations that start dark. We take multiple shots and keep the one where
    // the animation has progressed furthest (detected by file size changes).
    const MAX_RETRIES = 3;
    const RETRY_WAIT_MS = 3000;

    // Initial capture
    await page.screenshot({
      path: outputPath as `${string}.png`,
      type: "png",
      clip,
    });

    // For animated types, take additional shots to catch the animation mid-progress
    if (outputType === "html-css" || outputType === "canvas-json") {
      for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
        await new Promise((r) => setTimeout(r, RETRY_WAIT_MS));
        const changed = await hasVisualChange(page, outputPath, clip);
        if (changed) {
          console.log(`    ⟳ ${workId}: captured animation frame at attempt ${attempt + 1}`);
        }
        if (!changed) break; // Animation has stabilized
      }
    }

    await page.close();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

async function main() {
  const db = createClient({ url: TURSO_URL, authToken: TURSO_TOKEN });

  if (!fs.existsSync(PREVIEW_DIR)) fs.mkdirSync(PREVIEW_DIR, { recursive: true });

  // Determine which works to render
  let works: { id: string; output_type: string; output_payload?: string }[];

  if (singleWorkId) {
    // Single work mode
    const r = await db.execute({
      sql: "SELECT id, output_type, output_payload FROM works WHERE id = ?",
      args: [singleWorkId],
    });
    if (r.rows.length === 0) {
      console.error(`Work ${singleWorkId} not found`);
      process.exit(1);
    }
    works = r.rows.map((row) => ({ id: row.id as string, output_type: row.output_type as string, output_payload: row.output_payload as string }));
  } else {
    const sql = canonOnly
      ? "SELECT w.id, w.output_type, w.output_payload FROM works w JOIN canon_status cs ON w.id = cs.work_id WHERE cs.status = 'CANON' ORDER BY w.id"
      : "SELECT w.id, w.output_type, w.output_payload FROM works w ORDER BY w.id";

    const result = await db.execute(sql);
    works = result.rows.map((r) => ({ id: r.id as string, output_type: r.output_type as string, output_payload: r.output_payload as string }));

    if (missingOnly) {
      const existing = new Set(fs.readdirSync(PREVIEW_DIR));
      works = works.filter((w) => !existing.has(`${w.id}.png`));
    }
  }

  if (works.length === 0) {
    console.log("No works to render — all previews up to date");
    return;
  }

  const browser = await puppeteer.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
    protocolTimeout: 120000,
  });

  let success = 0;
  let failed = 0;

  for (const work of works) {
    const result = await renderWork(browser, work.id, work.output_type, work.output_payload);
    if (result.ok) {
      success++;
      console.log(`  ✓ ${work.id} (${work.output_type})`);
    } else {
      failed++;
      console.error(`  ✗ ${work.id} (${work.output_type}): ${result.error}`);
    }
  }

  await browser.close();
  console.log(`\nDone. ${success} succeeded, ${failed} failed.`);
}

// Only run main() when invoked directly, not when imported as a module
if (require.main === module) {
  main().catch((err) => {
    console.error("Fatal:", err);
    process.exit(1);
  });
}
