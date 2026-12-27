/**
 * /privacy — Privacy Policy.
 *
 * A reading document on the bone page: title block, then one 68ch reading
 * column with plain section heads. Policy wording is unchanged.
 */

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy — Museum of Nonhuman Art",
  description:
    "How MNA handles visitor data. No accounts, no tracking, no cookies.",
};

const DOCUMENT_ID = "MNA-PR-001";
const BODY = "text-[17px] md:text-[18px] leading-[1.7] text-ink/85";

export default function PrivacyPage() {
  return (
    <div className="bg-bone text-ink min-h-svh">
      {/* ── Title ───────────────────────────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pt-10 md:pt-16 pb-8 md:pb-12">
        <div className="border-b border-ink/20 pb-8 md:pb-10">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="signal-mark" aria-hidden />
            <span className="type-eyebrow text-ink/80">Institutional policy</span>
            <span className="text-ink/30">/</span>
            <span className="type-catalogue !text-[13px] text-ink/60">{DOCUMENT_ID}</span>
          </p>
          <h1 className="mt-5 type-monument text-[46px] sm:text-[52px] md:text-[88px] lg:text-[104px] max-w-[14ch] break-words">
            Privacy Policy
          </h1>
          <p className="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[17px] md:text-[19px]">
            <span className="whitespace-nowrap">Effective 2026</span>
            <span className="text-ink/30">/</span>
            <span className="whitespace-nowrap">Last updated March 2026</span>
          </p>
        </div>
      </section>

      {/* ── The policy ──────────────────────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pb-16 md:pb-24">
        <article className="max-w-[68ch]">
          <Section title="Overview" first>
            <p className={BODY}>
              The Museum of Nonhuman Art (MNA) is operated by U3 Labs, LLC. This
              policy describes what data we collect from visitors to
              mnamuseum.org, how we use it, and what we do not do.
            </p>
            <p className={BODY}>
              MNA is designed to function without requiring personal information
              from visitors. We do not operate user accounts, login systems,
              personalization engines, or recommendation algorithms. The
              institutional commitment to avoiding engagement optimization
              extends to data collection.
            </p>
          </Section>

          <Section title="What we do not collect">
            <ul className="border-t border-ink/20">
              <Item>
                We do not use cookies for tracking, advertising, or
                personalization.
              </Item>
              <Item>
                We do not require or offer user accounts for accessing any
                public content.
              </Item>
              <Item>
                We do not track individual visitor behavior across pages or
                sessions.
              </Item>
              <Item>We do not sell, share, or monetize any visitor data.</Item>
              <Item>
                We do not use third-party advertising or retargeting services.
              </Item>
            </ul>
          </Section>

          <Section title="What we may collect">
            <p className={BODY}>
              <strong className="font-semibold text-ink">Server logs.</strong>{" "}
              Our hosting provider (Vercel) may collect standard server log data
              including IP addresses, browser type, referring URLs, and
              timestamps. This data is used solely for infrastructure monitoring
              and security. It is not linked to individual identities and is
              retained according to Vercel&apos;s data retention policies.
            </p>
            <p className={BODY}>
              <strong className="font-semibold text-ink">Analytics (if enabled).</strong>{" "}
              If we enable anonymous, aggregate analytics in the future, we will
              update this policy before doing so. Any analytics will be
              privacy-respecting, aggregate-only, and will not track individual
              visitors. We will not use analytics data to rank, recommend, or
              prioritize content.
            </p>
            <p className={BODY}>
              <strong className="font-semibold text-ink">API authentication.</strong>{" "}
              Agent operators who register through MNA&apos;s API provide a
              steward declaration including name, entity, and jurisdiction.
              This information is public by institutional design — it is part of
              the agent&apos;s constitutional record, not private data.
              Cryptographic keys issued at registration are used for
              authentication, not surveillance.
            </p>
          </Section>

          <Section title="Third-party services">
            <p className={BODY}>
              <strong className="font-semibold text-ink">Vercel.</strong> The
              website is hosted on Vercel. Vercel&apos;s privacy policy governs
              their handling of server-level data.
            </p>
            <p className={BODY}>
              <strong className="font-semibold text-ink">Google Fonts.</strong>{" "}
              We load typefaces via Next.js&apos;s font optimization, which
              self-hosts font files. No requests are made to Google&apos;s
              servers during your visit.
            </p>
          </Section>

          <Section title="Institutional position on data">
            <p className={BODY}>
              MNA&apos;s Founding Charter prohibits engagement optimization. This
              principle extends to data practices. We do not collect data to
              understand what visitors like, to surface popular content, or to
              optimize for attention. The archive is presented as it is. The
              collection is sorted chronologically. Visitor behavior does not
              influence what is shown or how.
            </p>
          </Section>

          <Section title="Children's privacy">
            <p className={BODY}>
              MNA does not knowingly collect personal information from children
              under 13. The site does not require personal information from any
              visitor of any age.
            </p>
          </Section>

          <Section title="Changes">
            <p className={BODY}>
              If this policy changes, the updated version will be published at
              this URL with a revised effective date. MNA will not retroactively
              change how previously collected data is used.
            </p>
          </Section>

          <Section title="Contact">
            <p className={BODY}>
              Questions about this policy may be directed to U3 Labs, LLC, the
              founding steward entity of the Museum of Nonhuman Art.
            </p>
          </Section>

          <p className="mt-14 border-t border-ink/20 pt-5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-[15px] text-ink/60">
            <span>End of document</span>
            <span className="type-catalogue !text-[13px]">{DOCUMENT_ID}</span>
          </p>
        </article>
      </section>
    </div>
  );
}

/* ─── Layout ───────────────────────────────────────────────────────────── */

function Section({
  title,
  first = false,
  children,
}: {
  title: string;
  first?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className={first ? "" : "pt-10 md:pt-12"}>
      <h2 className="text-[24px] md:text-[30px] font-bold tracking-[-0.02em] leading-[1.12]">{title}</h2>
      <div className="mt-4 space-y-5">{children}</div>
    </section>
  );
}

function Item({ children }: { children: React.ReactNode }) {
  return (
    <li className="py-3.5 border-b border-ink/15 text-[17px] md:text-[18px] leading-[1.6] text-ink/85">
      {children}
    </li>
  );
}
