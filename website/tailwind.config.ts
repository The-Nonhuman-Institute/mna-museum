import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        /* The visual system (redesign, Dec 2026). The old names are kept and
           remapped so every page moves with it:
             ink        Void           immersive environments, primary text
             charcoal   Carbon         secondary dark surfaces
             warm-paper Limestone      archival environments
             bone       Gallery White  collection and editorial pages
           Signal Vermilion is the one accent, used for perhaps 2-3% of the
           interface: an active agent, the current exhibition, a selected
           item, an accession mark. Never as a fill for large areas, and
           never as text on light grounds (use signal-deep there). */
        ink: "#080909",
        charcoal: "#151616",
        graphite: "#424442",
        silver: "#A5A7A4",
        "warm-paper": "#E7E5DF",
        bone: "#F7F6F2",
        signal: "#FF4826",
        "signal-deep": "#C22E10",
        glitch: "#8A8AAB",
        "mna-white": "#FFFFFF",

        /* Semantic tokens resolved from CSS variables — enable mode switching
           via .mode-dark / .mode-light wrappers without rewriting utility classes. */
        background: "var(--background)",
        foreground: "var(--foreground)",
        muted: "var(--muted)",
        border: "var(--border)",
        accent: "var(--accent)",
        surface: "var(--surface)",
      },
      fontFamily: {
        /* Interface (Inter) is the default sans across the site */
        sans: ["var(--font-interface)", "system-ui", "sans-serif"],
        interface: ["var(--font-interface)", "system-ui", "sans-serif"],
        display: ["var(--font-interface)", "system-ui", "sans-serif"],
        serif: ["var(--font-interface)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
    },
  },
  plugins: [],
};
export default config;
