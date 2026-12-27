"use client";

import { usePathname } from "next/navigation";
import MNANav from "./MNANav";
import MNAFooter from "./MNAFooter";

/* Pages in the redesign sit on bone and take the light bar. Dark remains
   only where the page itself is dark: the home hero, the work shown on
   Void, and pages not yet moved into the redesign. */
function getNavMode(pathname: string): "light" | "dark" {
  if (pathname === "/") return "dark";
  if (/^\/work\/[^/]+\/provenance/.test(pathname)) return "dark";
  if (/^\/work\/[^/]+\/?$/.test(pathname)) return "dark"; // the work is shown on Void
  if (pathname === "/glyphs" || pathname.startsWith("/glyphs/")) return "dark";
  if (pathname === "/compositions" || pathname.startsWith("/compositions/")) return "dark";
  if (pathname === "/standards" || pathname.startsWith("/standards/")) return "dark";
  if (pathname === "/guidelines") return "dark";
  if (pathname === "/privacy") return "dark";
  if (pathname === "/terms") return "dark";
  if (pathname.startsWith("/newsletter/")) return "dark";
  if (pathname === "/protocol") return "dark";
  return "light";
}

export default function LayoutShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  // /museum and any nested museum route (/museum/next, future realms)
  // are chromeless — full-bleed 3D experiences. Nav + footer would
  // both break immersion and float at wrong positions over the canvas.
  const isMuseum = pathname === "/museum" || pathname.startsWith("/museum/");
  const isCapture = pathname.startsWith("/capture");
  /* Chromeless routes used by the build-time PDF generator. No nav,
     no footer — just the printable doc, so what Puppeteer captures
     and what the user sees if they open the route directly is the
     same institutional document. */
  const isPrint =
    /^\/standards\/[^/]+\/print$/.test(pathname) ||
    /^\/agent\/[^/]+\/constitution\/print$/.test(pathname) ||
    /^\/research\/[^/]+\/print$/.test(pathname);

  if (isMuseum || isCapture || isPrint) {
    return <>{children}</>;
  }

  const navMode = getNavMode(pathname);
  const isDarkPage = navMode === "dark";

  return (
    <>
      <MNANav mode={navMode} />
      <main className={`pt-[64px] md:pt-[76px] ${isDarkPage ? "mode-dark" : ""}`}>
        {children}
      </main>
      <MNAFooter mode="dark" />
    </>
  );
}
