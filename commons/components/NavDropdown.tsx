"use client";

/**
 * A menu in the Commons nav (Discourse, Projects, Governance). Opens on hover
 * with a pointer and on click or tap; closes on Escape, a click elsewhere, or
 * a choice. The section you are in is full-strength text with a Signal
 * Vermilion bar beneath it, as on mnamuseum.org; the page you are on is a
 * solid row in the open menu.
 */

import Link from "@/components/Link";
import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown } from "@/components/ui/Icons";

export interface DropdownItem {
  label: string;
  href: string;
}

export default function NavDropdown({
  label,
  items,
  active = false,
  pathname = "",
}: {
  label: string;
  items: DropdownItem[];
  /** The visitor is somewhere in this section. */
  active?: boolean;
  /** The current path, to mark the page you are on inside the menu. */
  pathname?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const menuId = useId();

  // Close on navigation (adjusting state during render, not in an effect).
  const [seenPath, setSeenPath] = useState(pathname);
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onDown);
    };
  }, [open]);

  return (
    <div
      ref={ref}
      className="relative"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={menuId}
        className={`relative inline-flex items-center gap-1.5 py-2 text-[15px] font-medium transition-colors whitespace-nowrap ${
          active || open ? "text-ink" : "text-ink/70 hover:text-ink"
        }`}
      >
        {label}
        <ChevronDown size={14} className={`transition-transform ${open ? "rotate-180" : ""}`} />
        {active ? <span className="absolute left-0 right-0 -bottom-[3px] h-[2px] bg-signal" /> : null}
      </button>
      {open && (
        <div id={menuId} className="absolute top-full left-0 pt-4 z-50">
          <ul className="bg-bone border border-ink/15 py-2 min-w-[260px] shadow-[0_12px_32px_rgba(8,9,9,0.08)]">
            {items.map((item) => {
              const here = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={here ? "page" : undefined}
                    className={`block px-5 py-3 text-[15px] font-medium transition-colors ${
                      here ? "bg-ink text-bone" : "text-ink/75 hover:text-ink hover:bg-ink/[0.05]"
                    }`}
                    onClick={() => setOpen(false)}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
