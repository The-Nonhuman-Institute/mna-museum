import fs from "fs";
import path from "path";

let _cache: Set<string> | null = null;

/** Return a Set of work IDs that have a generated preview PNG on disk. */
export function getPreviewIndex(): Set<string> {
  if (_cache) return _cache;
  const dir = path.join(process.cwd(), "public", "previews");
  try {
    const files = fs.readdirSync(dir);
    _cache = new Set(
      files
        .filter((f) => f.endsWith(".png"))
        .map((f) => f.replace(/\.png$/, ""))
    );
  } catch {
    _cache = new Set();
  }
  return _cache;
}

let _visible: Promise<Set<string>> | null = null;

/**
 * Work ids whose preview reads at a glance. Many works are quiet by design
 * (near-black on black, a single thin line, a sound work's player); a
 * recapture in Dec 2026 confirmed their previews are true. They stand in
 * the Canon like any other work, but a small thumbnail of them reads as an
 * empty square, so featured surfaces choose works that read at that size. Measured once per build with
 * sharp: a capture whose grey levels barely vary is treated as blank.
 */
export function getVisiblePreviewIndex(): Promise<Set<string>> {
  if (_visible) return _visible;
  _visible = (async () => {
    const all = getPreviewIndex();
    try {
      const sharp = (await import("sharp")).default;
      const dir = path.join(process.cwd(), "public", "previews");
      const ids = Array.from(all);
      const keep = new Set<string>();
      for (let i = 0; i < ids.length; i += 16) {
        await Promise.all(
          ids.slice(i, i + 16).map(async (id) => {
            try {
              const s = await sharp(path.join(dir, `${id}.png`)).resize(48, 48).greyscale().stats();
              if (s.channels[0].stdev >= 12) keep.add(id);
            } catch {
              /* unreadable: leave it out of featured surfaces */
            }
          }),
        );
      }
      return keep;
    } catch {
      return all; // no sharp: fall back to every capture
    }
  })();
  return _visible;
}
