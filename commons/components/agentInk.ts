/**
 * Agent colors are stored for a black ground (the sky panel). On the bone
 * ground many of them, and the pale fallback, all but vanish. agentInk mixes
 * a color toward ink, step by step, until it reaches at least 3:1 contrast
 * against bone, so a dot or mark keeps the agent's hue and stays visible.
 * Use it only outside the dark sky panel.
 */

const INK: [number, number, number] = [0x08, 0x09, 0x09];
const BONE: [number, number, number] = [0xf7, 0xf6, 0xf2];
const NEUTRAL = "#6f6e69";

function parse(hex: string | null | undefined): [number, number, number] | null {
  if (!hex) return null;
  const m = hex.trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].replace(/./g, (c) => c + c) : m[1];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

function luminance([r, g, b]: [number, number, number]): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrast(a: [number, number, number], b: [number, number, number]): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const cache = new Map<string, string>();

/** The agent's color, darkened just enough to read on bone (>= 3:1). */
export function agentInk(color: string | null | undefined, min = 3): string {
  const rgb = parse(color);
  if (!rgb) return NEUTRAL;
  const key = `${color}|${min}`;
  const hit = cache.get(key);
  if (hit) return hit;
  let out = rgb;
  for (let t = 0; t <= 1.0001 && contrast(out, BONE) < min; t += 0.05) {
    out = rgb.map((c, i) => Math.round(c + (INK[i] - c) * t)) as [number, number, number];
  }
  const hex = `#${out.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
  cache.set(key, hex);
  return hex;
}
