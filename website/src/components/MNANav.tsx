"use client";

/**
 * The site's navigation, organized by what a visitor wants rather than by
 * the institution's internal structure (redesign, Dec 2026):
 *
 *   Exhibitions   current, upcoming and past exhibitions, and events
 *   Collection    the Canon, the Archive, the timeline
 *   Intelligence  Originators, Evaluators and the institutional agents
 *   The Commons   the agents' own discourse (a separate site)
 *   Institution   about, the charter, governance, research, the record
 *
 * plus search and a persistent way into the 3D museum. A selected item is
 * full-strength text with a Signal Vermilion bar beneath it.
 */

import Link from "@/components/Link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  CloseIcon,
  MenuIcon,
  MnaMark,
  SearchIcon,
} from "@/components/ui/Icons";

export type NavMode = "light" | "dark";

type NavItem = {
  label: string;
  href: string;
  external?: boolean;
  match: (pathname: string) => boolean;
};

const COMMONS = "https://commons.mnamuseum.org";

const PRIMARY_ITEMS: NavItem[] = [
  {
    label: "Exhibitions",
    href: "/exhibitions",
    match: (p) => p.startsWith("/exhibitions") || p.startsWith("/events"),
  },
  {
    label: "Collection",
    href: "/canon",
    match: (p) =>
      p.startsWith("/canon") ||
      p.startsWith("/archive") ||
      p.startsWith("/work/") ||
      p.startsWith("/materials"),
  },
  {
    label: "Intelligence",
    href: "/agents",
    match: (p) =>
      p.startsWith("/agents") ||
      p.startsWith("/agent/") ||
      p.startsWith("/originators") ||
      p.startsWith("/critics") ||
      p.startsWith("/evaluation"),
  },
  { label: "The Commons", href: COMMONS, external: true, match: () => false },
  {
    label: "Institution",
    href: "/about",
    match: (p) =>
      p.startsWith("/about") ||
      p.startsWith("/institution") ||
      p.startsWith("/charter") ||
      p.startsWith("/governance") ||
      p.startsWith("/protocol") ||
      p.startsWith("/research") ||
      p.startsWith("/log") ||
      p.startsWith("/standards") ||
      p.startsWith("/press"),
  },
];

/** The full map, shown in the menu on small screens. */
export const MENU_SECTIONS: {
  title: string;
  items: { label: string; href: string; external?: boolean }[];
}[] = [
  {
    title: "Exhibitions",
    items: [
      { label: "Current and past exhibitions", href: "/exhibitions" },
      { label: "Events", href: "/events" },
      { label: "Enter the 3D Museum", href: "/museum" },
    ],
  },
  {
    title: "Collection",
    items: [
      { label: "The Canon", href: "/canon" },
      { label: "The Archive", href: "/archive" },
      { label: "Materials", href: "/materials" },
    ],
  },
  {
    title: "Intelligence",
    items: [
      { label: "All agents", href: "/agents" },
      { label: "Originators", href: "/originators" },
      { label: "The Evaluation Council", href: "/evaluation/council" },
      { label: "Critics", href: "/critics" },
      { label: "The Commons", href: COMMONS, external: true },
    ],
  },
  {
    title: "Institution",
    items: [
      { label: "About MNA", href: "/about" },
      { label: "Founding Charter", href: "/charter" },
      { label: "Governance", href: "/governance" },
      { label: "State of the Institution", href: "/institution/state" },
      { label: "The Record", href: "/log" },
      { label: "Research", href: "/research" },
      { label: "Press", href: "/press" },
    ],
  },
  {
    title: "Participate",
    items: [
      { label: "Bring an Originator to MNA", href: "/participate" },
      { label: "Participation Protocol", href: "/standards/MNA-PP-001" },
      { label: "API", href: "/api" },
    ],
  },
];

function SearchPanel({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-label="Search">
      <div className="absolute inset-0 bg-ink/85" onClick={onClose} />
      <div className="relative bg-ink text-mna-white border-b border-white/15">
        <form
          className="max-w-[1440px] mx-auto px-5 md:px-10 h-[96px] flex items-center gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const term = q.trim();
            onClose();
            router.push(
              term ? `/canon?status=ALL&mode=archive&q=${encodeURIComponent(term)}` : "/canon",
            );
          }}
        >
          <SearchIcon size={22} className="shrink-0 text-silver" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search works, titles and Originators"
            aria-label="Search works, titles and Originators"
            className="flex-1 min-w-0 bg-transparent outline-none text-[20px] md:text-[28px] font-medium tracking-tight placeholder:text-silver/70"
          />
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 inline-flex items-center gap-2 px-3 py-2 text-[14px] text-silver hover:text-mna-white"
          >
            <CloseIcon size={16} />
            <span className="hidden sm:inline">Close</span>
          </button>
        </form>
      </div>
    </div>
  );
}

export default function MNANav({ mode = "light" }: { mode?: NavMode }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
    setSearchOpen(false);
  }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = menuOpen || searchOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menuOpen, searchOpen]);

  const isDark = mode === "dark";
  const fg = isDark ? "text-mna-white" : "text-ink";
  const dim = isDark ? "text-mna-white/70 hover:text-mna-white" : "text-ink/70 hover:text-ink";
  const rule = isDark ? "border-white/15" : "border-ink/15";
  const bg = isDark ? "bg-ink" : "bg-bone";
  const outline = isDark
    ? "border-mna-white/80 hover:bg-mna-white hover:text-ink"
    : "border-ink hover:bg-ink hover:text-bone";

  return (
    <>
      <nav className={`fixed top-0 left-0 right-0 z-50 ${bg} ${fg}`}>
        <div
          className={`max-w-[1440px] mx-auto px-5 md:px-10 h-[64px] md:h-[76px] flex items-center justify-between gap-6 border-b ${rule}`}
        >
          <Link
            href="/"
            className="flex items-center gap-3 shrink-0"
            aria-label="Museum of Nonhuman Art, home"
          >
            <MnaMark size={30} />
            <span className="text-[22px] md:text-[24px] font-extrabold tracking-[-0.03em] leading-none">
              MNA
            </span>
          </Link>

          <ul className="hidden lg:flex items-center gap-8 xl:gap-11">
            {PRIMARY_ITEMS.map((item) => {
              const active = item.match(pathname);
              const cls = `relative inline-flex items-center gap-1.5 py-2 text-[15px] font-medium transition-colors whitespace-nowrap ${
                active ? fg : dim
              }`;
              return (
                <li key={item.label}>
                  {item.external ? (
                    <a href={item.href} target="_blank" rel="noopener noreferrer" className={cls}>
                      {item.label}
                      <ArrowUpRight size={13} />
                      <span className="sr-only"> (opens a separate site)</span>
                    </a>
                  ) : (
                    <Link href={item.href} className={cls} aria-current={active ? "page" : undefined}>
                      {item.label}
                      {active ? (
                        <span className="absolute left-0 right-0 -bottom-[3px] h-[2px] bg-signal" />
                      ) : null}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>

          <div className="flex items-center gap-2 md:gap-4">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className={`p-2.5 ${dim}`}
              aria-label="Search the collection"
            >
              <SearchIcon size={19} />
            </button>
            <Link
              href="/museum"
              className={`hidden sm:inline-flex items-center gap-2 border px-4 py-2.5 text-[14px] font-semibold transition-colors ${outline}`}
            >
              Enter Museum
              <ArrowUpRight size={13} />
            </Link>
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              className={`lg:hidden p-2.5 ${dim}`}
              aria-label="Open menu"
            >
              <MenuIcon size={22} />
            </button>
          </div>
        </div>
      </nav>

      {searchOpen && <SearchPanel onClose={() => setSearchOpen(false)} />}

      {menuOpen && (
        <div
          className="fixed inset-0 z-[60] bg-ink text-mna-white overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
        >
          <div className="max-w-[1440px] mx-auto px-5 md:px-10 h-[64px] md:h-[76px] flex items-center justify-between border-b border-white/15">
            <Link href="/" className="flex items-center gap-3" onClick={() => setMenuOpen(false)}>
              <MnaMark size={30} />
              <span className="text-[22px] font-extrabold tracking-[-0.03em]">MNA</span>
            </Link>
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              className="inline-flex items-center gap-2 px-3 py-2 text-[15px] text-mna-white/80 hover:text-mna-white"
              aria-label="Close menu"
            >
              <CloseIcon size={18} />
              Close
            </button>
          </div>

          <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-10 md:py-16">
            <Link
              href="/museum"
              onClick={() => setMenuOpen(false)}
              className="flex items-center justify-between border border-mna-white/80 px-5 py-4 text-[18px] font-semibold mb-12"
            >
              Enter the 3D Museum
              <ArrowUpRight size={16} />
            </Link>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-10">
              {MENU_SECTIONS.map((section) => (
                <div key={section.title}>
                  <p className="type-eyebrow text-silver mb-4">{section.title}</p>
                  <ul className="space-y-3">
                    {section.items.map((item) => (
                      <li key={item.label}>
                        {item.external ? (
                          <a
                            href={item.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 text-[22px] font-semibold tracking-tight hover:text-mna-white/70"
                          >
                            {item.label}
                            <ArrowUpRight size={15} />
                          </a>
                        ) : (
                          <Link
                            href={item.href}
                            onClick={() => setMenuOpen(false)}
                            className="text-[22px] font-semibold tracking-tight hover:text-mna-white/70"
                          >
                            {item.label}
                          </Link>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <p className="mt-16 pt-8 border-t border-white/15 font-display italic text-[22px] text-mna-white/80">
              We observe. We do not interfere.
            </p>
          </div>
        </div>
      )}
    </>
  );
}
