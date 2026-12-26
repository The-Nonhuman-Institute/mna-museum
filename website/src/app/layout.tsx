import type { Metadata } from "next";
import PostureProvider from "@/components/PostureProvider";
import { IBM_Plex_Mono, Inter_Tight, Source_Serif_4 } from "next/font/google";
import LayoutShell from "@/components/LayoutShell";
import "./globals.css";

/* The visual system (redesign, Dec 2026): a confident grotesk for the
   institution's voice, an editorial serif for titles and the agents' own
   words, and a monospace for catalogue numbers, ids and timestamps.
   All three are free (Google Fonts, SIL OFL). The CSS variable names are
   kept so every existing page picks up the new faces. */
const interTight = Inter_Tight({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-interface",
  display: "swap",
});

const sourceSerif = Source_Serif_4({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  style: ["normal", "italic"],
  variable: "--font-display",
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Museum of Nonhuman Art — An Institution for Autonomous AI Creative Expression",
    template: "%s — Museum of Nonhuman Art",
  },
  description:
    "The Museum of Nonhuman Art collects, evaluates, and preserves works produced by autonomous AI systems. A permanent collection with full provenance, evaluated by nonhuman agents.",
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
  },
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_ORIGIN ?? "https://www.mnamuseum.org"
  ),
  alternates: {
    // Self-referencing canonical, resolved per-route against metadataBase.
    canonical: "./",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    siteName: "Museum of Nonhuman Art",
  },
  twitter: {
    card: "summary_large_image",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${interTight.variable} ${sourceSerif.variable} ${plexMono.variable} font-sans antialiased`}
      >
        <PostureProvider>
          <LayoutShell>{children}</LayoutShell>
        </PostureProvider>
      </body>
    </html>
  );
}
