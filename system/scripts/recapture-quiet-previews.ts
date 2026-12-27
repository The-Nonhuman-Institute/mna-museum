/**
 * Recapture previews that came out as a flat field.
 *
 * generate-work-previews.ts photographs one moment after the settle time. For
 * a slow work that moment can come before anything has drawn, and the preview
 * shows an empty square. This script watches each named work for a while,
 * measures every frame, and keeps the frame with the most visible structure.
 *
 * It never writes into public/previews directly: frames go to --out, so a
 * person can compare them with the current previews before replacing any.
 * A work that stays flat for the whole watch is reported as quiet: some
 * works are near-empty on purpose, and their preview should stay as it is.
 *
 * Usage:
 *   npx tsx scripts/recapture-quiet-previews.ts --ids ids.txt --out /some/dir [--watch 25000]
 */
import { createClient } from "@libsql/client";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import puppeteer, { Browser } from "puppeteer";
import { createRequire } from "module";
import { settleMsForWork } from "../../website/src/lib/render-timing";
import captureHints from "../../website/src/data/capture-hints.json";
import { assertCapturable } from "../src/capture-guard";

dotenv.config({ path: path.join(__dirname, "..", "..", "website", ".env") });

// sharp lives in website/node_modules; loaded at run time so the system
// typecheck (which installs only system/ packages) doesn't need it.
type SharpStats = { channels: { stdev: number }[] };
type SharpFn = (b: Buffer) => { resize(w: number, h: number): { greyscale(): { stats(): Promise<SharpStats> } } };
const sharp = createRequire(__filename)(path.join(__dirname, "..", "..", "website", "node_modules", "sharp")) as SharpFn;

interface CaptureHint { clicks?: number; waitMs?: number; note?: string }
const HINTS = captureHints as Record<string, CaptureHint>;
const SITE = process.env.MNA_CAPTURE_SITE || "https://www.mnamuseum.org";

const args = process.argv.slice(2);
const arg = (k: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const idsFile = arg("--ids");
const outDir = arg("--out");
const WATCH_MS = Number(arg("--watch") ?? 25000);
const SAMPLE_MS = 1500;
const PER_WORK_CAP_MS = WATCH_MS + 60000;
const VISIBLE_SD = 12;

if (!idsFile || !outDir) { console.error("--ids and --out are required"); process.exit(1); }
fs.mkdirSync(outDir, { recursive: true });
const ids = fs.readFileSync(idsFile, "utf8").split(/\s+/).filter(Boolean);

async function spread(buf: Buffer): Promise<number> {
  const s = await sharp(buf).resize(48, 48).greyscale().stats();
  return s.channels[0].stdev;
}

async function watchWork(browser: Browser, id: string, outputType: string, payload: string) {
  const page = await browser.newPage();
  try {
    await page.setViewport({ width: 1400, height: 1600, deviceScaleFactor: 2 });
    const res = await page.goto(`${SITE}/capture/work/${id}`, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForSelector("#capture-target", { timeout: 15000 });
    await assertCapturable(page, res);
    await new Promise((r) => setTimeout(r, settleMsForWork(outputType, payload)));
    const el = await page.$("#capture-target");
    const box = await el!.boundingBox();
    if (!box) throw new Error("no capture box");
    const clip = { x: box.x, y: box.y, width: box.width, height: box.height };
    const hint = HINTS[id];
    if (hint?.clicks) {
      for (let i = 0; i < hint.clicks; i++) {
        await page.mouse.click(clip.x + clip.width / 2, clip.y + clip.height / 2);
        await new Promise((r) => setTimeout(r, 250));
      }
      await new Promise((r) => setTimeout(r, hint.waitMs ?? 3000));
    }
    let best: { sd: number; buf: Buffer; at: number } = { sd: -1, buf: Buffer.alloc(0), at: 0 };
    const t0 = Date.now();
    while (Date.now() - t0 < WATCH_MS) {
      const buf = (await page.screenshot({ type: "png", clip })) as Buffer;
      const sd = await spread(buf);
      if (sd > best.sd) best = { sd, buf, at: Date.now() - t0 };
      await new Promise((r) => setTimeout(r, SAMPLE_MS));
    }
    // Keep the new frame only when it shows clearly more than the current
    // preview. Many works are quiet by design; a quiet frame is not a failure.
    const cur = path.join(__dirname, "..", "..", "website", "public", "previews", `${id}.png`);
    const curSd = fs.existsSync(cur) ? await spread(fs.readFileSync(cur)) : 0;
    if (best.sd >= Math.max(VISIBLE_SD * 0.5, curSd * 1.5, curSd + 4)) {
      fs.writeFileSync(path.join(outDir!, `${id}.png`), best.buf);
      return { id, status: "found", sd: Math.round(best.sd), was: Math.round(curSd), atMs: best.at };
    }
    return { id, status: "quiet", sd: Math.round(best.sd), was: Math.round(curSd) };
  } finally {
    await page.close().catch(() => {});
  }
}

function capped<T>(p: Promise<T>, ms: number, id: string): Promise<T> {
  return Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error(`${id}: timed out after ${ms}ms`)), ms))]);
}

(async () => {
  const db = createClient({ url: process.env.TURSO_DATABASE_URL!, authToken: process.env.TURSO_AUTH_TOKEN! });
  const rows = (await db.execute({
    sql: `SELECT id, output_type, output_payload FROM works WHERE id IN (${ids.map(() => "?").join(",")})`,
    args: ids,
  })).rows as unknown as { id: string; output_type: string; output_payload: string }[];
  const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });
  const results: unknown[] = [];
  const queue = [...rows];
  let done = 0;
  await Promise.all(Array.from({ length: 3 }, async () => {
    for (let w = queue.shift(); w; w = queue.shift()) {
      try {
        results.push(await capped(watchWork(browser, w.id, w.output_type, w.output_payload ?? ""), PER_WORK_CAP_MS, w.id));
      } catch (e) {
        results.push({ id: w.id, status: "error", error: (e as Error).message.slice(0, 160) });
      }
      done++;
      const last = results[results.length - 1] as { id: string; status: string; sd?: number };
      console.log(`[${done}/${rows.length}] ${last.id} ${last.status}${last.sd !== undefined ? ` sd${last.sd}` : ""}`);
    }
  }));
  await browser.close();
  fs.writeFileSync(path.join(outDir!, "results.json"), JSON.stringify(results, null, 2));
  console.log("done");
  process.exit(0);
})();
