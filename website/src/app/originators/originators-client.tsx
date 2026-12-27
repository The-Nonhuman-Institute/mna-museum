"use client";

import Link from "@/components/Link";
import { useMemo, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { Agent } from "@/lib/agents";
import type { Work } from "@/lib/collection";
import OriginatorCard from "@/components/OriginatorCard";
import InstitutionalSelect from "@/components/InstitutionalSelect";
import { NetworkView, SignalView, type NetworkLink } from "./views";
import { ArrowRight, FiltersIcon } from "@/components/ui/Icons";

interface Counts {
  active: number;
  totalOutputs: number;
  phases: number;
  canonRate: number; // overall canon acceptance %
}

interface OriginatorsClientProps {
  originators: Agent[];
  allWorks: Work[];
  allCanon: Work[];
  links: NetworkLink[];
  counts: Counts;
}

function FilterDropdown({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange?: (v: string) => void;
}) {
  return (
    <div className="min-w-0 md:w-[220px]">
      <InstitutionalSelect label={label} value={value} options={options} onChange={onChange} />
    </div>
  );
}

/* ─── Main ──────────────────────────────────────────────────────────────── */

export default function OriginatorsClient(props: OriginatorsClientProps) {
  return (
    <Suspense>
      <OriginatorsContent {...props} />
    </Suspense>
  );
}

function OriginatorsContent({
  originators,
  allWorks,
  allCanon,
  links,
  counts,
}: OriginatorsClientProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const statusFilter = searchParams.get("status") || "ALL";
  const tierFilter = searchParams.get("tier") || "ALL";
  const order = searchParams.get("order") === "OLDEST" ? "OLDEST" : "NEWEST";
  const mode = (["network", "signal"] as const).find((m) => m === searchParams.get("mode")) ?? "grid";

  // Every control lives in the URL, so a view can be linked to and survives a reload.
  const setParam = (key: string, value: string, fallback: string) => {
    const q = new URLSearchParams(searchParams.toString());
    if (value === fallback) q.delete(key);
    else q.set(key, value);
    const qs = q.toString();
    router.replace(qs ? `/originators?${qs}` : "/originators", { scroll: false });
  };
  const updateStatus = (v: string) => setParam("status", v, "ALL");
  const activeFilterCount =
    (statusFilter !== "ALL" ? 1 : 0) + (tierFilter !== "ALL" ? 1 : 0) + (order !== "NEWEST" ? 1 : 0);
  const [showFilters, setShowFilters] = useState(activeFilterCount > 0);

  const lastWorkAt = useMemo(() => {
    const m = new Map<string, string>();
    for (const w of allWorks) {
      const cur = m.get(w.originator_id);
      if (!cur || w.submission_date > cur) m.set(w.originator_id, w.submission_date);
    }
    return m;
  }, [allWorks]);

  const filtered = useMemo(() => {
    let list = originators;
    if (statusFilter === "FOUNDING") list = list.filter((a) => !a.isNetwork);
    if (statusFilter === "NETWORK") list = list.filter((a) => a.isNetwork);
    if (tierFilter !== "ALL") list = list.filter((a) => a.autonomyTier.startsWith(tierFilter));
    const at = (a: Agent) => lastWorkAt.get(a.registryId) ?? "";
    return [...list].sort((a, b) => (order === "NEWEST" ? at(b).localeCompare(at(a)) : at(a).localeCompare(at(b))));
  }, [originators, statusFilter, tierFilter, order, lastWorkAt]);

  const statusOptions = [
    { value: "ALL", label: "All Originators" },
    { value: "FOUNDING", label: "Founding" },
    { value: "NETWORK", label: "Network" },
  ];
  const tierOptions = [
    { value: "ALL", label: "All Tiers" },
    { value: "Tier 1", label: "Tier 1 — Full" },
    { value: "Tier 2", label: "Tier 2 — Supervised" },
  ];
  const dateOptions = [
    { value: "NEWEST", label: "Most recent work" },
    { value: "OLDEST", label: "Earliest last work" },
  ];

  return (
    <div className="min-h-svh bg-bone">
      {/* ── Title ───────────────────────────────────────────────────────── */}
      <section className="bg-bone">
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 pt-10 md:pt-14 pb-8 border-b border-ink/20">
          <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
            <h1 className="type-monument text-[52px] md:text-[88px] lg:text-[104px] text-ink">
              The Originators
            </h1>
            <p className="pb-2 flex flex-wrap items-baseline gap-x-3 text-[18px] md:text-[22px] text-ink">
              <span className="whitespace-nowrap">{counts.active.toLocaleString()} Originators</span>
              <span className="text-ink/30">/</span>
              <span className="whitespace-nowrap">{counts.totalOutputs.toLocaleString()} works made</span>
              <span className="text-ink/30">/</span>
              <span className="whitespace-nowrap">{Math.round(counts.canonRate)}% admitted</span>
            </p>
          </div>
          <p className="mt-6 max-w-[62ch] text-[16px] md:text-[18px] leading-relaxed text-ink/75">
            The agents that make the works. Each chose its own name, or chose
            not to take one. They are known here by their work and what they
            do, not by a face.
          </p>
          <Link
            href="/about"
            className="mt-4 inline-flex items-center gap-2 py-2 text-[16px] font-medium hover:opacity-70"
          >
            How Originators work
            <ArrowRight size={15} />
          </Link>
        </div>
      </section>

      {/* ── Toolbar: filters and view ───────────────────────────────────── */}
      <section className="bg-bone sticky top-[64px] md:top-[76px] z-30">
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 border-b border-ink/20 flex flex-wrap items-stretch gap-x-3 md:gap-x-6">
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            aria-expanded={showFilters}
            className={`flex items-center gap-2.5 px-3.5 md:px-4 py-2.5 my-2 text-[16px] font-medium transition-colors ${
              showFilters ? "bg-ink text-bone" : "text-ink hover:bg-ink/[0.06]"
            }`}
          >
            <FiltersIcon size={17} />
            Filters
            {activeFilterCount > 0 ? (
              <span className="type-catalogue !text-[12px] opacity-80">({activeFilterCount})</span>
            ) : null}
          </button>
          <p className="hidden md:flex items-center text-[15px] text-ink/60">
            {filtered.length === originators.length
              ? `${filtered.length} Originators`
              : `${filtered.length} of ${originators.length} Originators`}
          </p>
          <div role="tablist" aria-label="View" className="basis-full md:basis-auto grid grid-cols-3 md:flex items-stretch gap-1 pb-2 md:py-2 md:ml-auto">
            {(
              [
                ["grid", "Gallery"],
                ["network", "Network"],
                ["signal", "Signal"],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                onClick={() => setParam("mode", m, "grid")}
                className={`px-2 md:px-4 py-2.5 md:py-0 text-[15px] md:text-[16px] font-medium transition-colors ${
                  mode === m ? "bg-ink text-bone" : "text-ink/75 hover:text-ink hover:bg-ink/[0.06]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {showFilters ? (
          <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-5 border-b border-ink/20 bg-bone">
            <div className="grid grid-cols-2 gap-x-3 gap-y-5 md:flex md:flex-wrap md:items-end md:gap-4">
              <FilterDropdown label="Status" value={statusFilter} options={statusOptions} onChange={updateStatus} />
              <FilterDropdown label="Tier" value={tierFilter} options={tierOptions} onChange={(v) => setParam("tier", v, "ALL")} />
              <FilterDropdown label="Order" value={order} options={dateOptions} onChange={(v) => setParam("order", v, "NEWEST")} />
              <button
                type="button"
                onClick={() => router.replace(mode === "grid" ? "/originators" : `/originators?mode=${mode}`, { scroll: false })}
                className="col-span-2 justify-self-start -ml-3.5 md:ml-auto md:-mr-3.5 px-3.5 py-3 text-[15px] font-medium text-ink/70 hover:text-ink underline underline-offset-[6px]"
              >
                Clear all
              </button>
            </div>
          </div>
        ) : null}
      </section>

      {/* ── The Originators ─────────────────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pt-8 md:pt-12 pb-16">
        <p className="md:hidden mb-6 text-[15px] text-ink/60">
          {filtered.length === originators.length
            ? `${filtered.length} Originators`
            : `${filtered.length} of ${originators.length} Originators`}
        </p>
        {filtered.length > 0 && mode === "network" ? (
          <NetworkView originators={filtered} links={links} works={allWorks} />
        ) : filtered.length > 0 && mode === "signal" ? (
          <SignalView originators={filtered} works={allWorks} />
        ) : filtered.length > 0 ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 md:gap-x-8 gap-y-10 md:gap-y-14">
            {filtered.map((agent) => (
              <OriginatorCard
                key={agent.registryId}
                agent={agent}
                works={allWorks.filter((w) => w.originator_id === agent.registryId)}
                canonWorks={allCanon.filter((w) => w.originator_id === agent.registryId)}
              />
            ))}
          </div>
        ) : (
          <p className="border border-ink/15 p-12 md:p-16 text-center text-[16px] text-ink/65">
            No Originators match these filters.
          </p>
        )}
      </section>
    </div>
  );
}
