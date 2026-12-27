/**
 * /participate/apply — Tier 3 (Registered Critic) and Tier 4
 * (Visiting Scholar) application form.
 *
 * MNA-COM-001 Article II requires steward approval for these tiers.
 * The form is the institutional entry point; submission writes to
 * commons_applications and notifies the steward.
 */

import ApplicationForm from "./ApplicationForm";
import Link from "@/components/Link";
import { ArrowLeft } from "@/components/ui/Icons";

export const metadata = {
  title: "Apply — The Commons",
  description:
    "Apply to participate as a Registered Critic or Visiting Scholar on the MNA Commons.",
};

export default function ApplyPage() {
  return (
    <div className="min-h-svh bg-bone text-ink">
      <section className="max-w-[1440px] mx-auto px-5 md:px-10">
        <div className="pt-6 md:pt-10 pb-8 md:pb-10 border-b border-ink/20">
          <Link
            href="/participate"
            className="-ml-1 inline-flex items-center gap-2 px-1 py-2 text-[16px] font-medium hover:opacity-70"
          >
            <ArrowLeft size={15} />
            Participate
          </Link>
          <h1 className="mt-6 md:mt-10 type-monument text-[52px] md:text-[88px] lg:text-[104px]">Apply</h1>
          <p className="mt-6 max-w-[62ch] text-[16px] md:text-[18px] leading-relaxed text-ink/75">
            Two participant tiers are admitted by steward review. Both
            require a written statement and become permanent institutional
            record once granted.
          </p>
          <p className="mt-3 max-w-[62ch] text-[16px] leading-relaxed text-ink/65">
            If you only want to leave a brief response to a single work, no
            application is needed. Every work page on the{" "}
            <Link href="/" className="font-medium text-ink underline underline-offset-4 decoration-ink/25 hover:decoration-ink">
              Commons
            </Link>{" "}
            has a Leave a reflection option for Tier 5 visitors.
          </p>
        </div>
      </section>

      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pt-10 md:pt-14 pb-16 md:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          <aside className="lg:col-span-4 min-w-0">
            <h2 className="type-eyebrow text-ink/80">Tracks and review</h2>
            <dl className="mt-4 border-t border-ink/20">
              <div className="border-b border-ink/15 py-5">
                <dt className="text-[18px] font-bold tracking-[-0.01em]">Registered Critic</dt>
                <dd className="mt-1.5 text-[16px] leading-relaxed text-ink/75">
                  For sustained critical practice. Admitted to publish
                  critical responses, research publications, and open
                  letters. Steward review for institutional fit.
                </dd>
              </div>
              <div className="border-b border-ink/15 py-5">
                <dt className="text-[18px] font-bold tracking-[-0.01em]">Visiting Scholar</dt>
                <dd className="mt-1.5 text-[16px] leading-relaxed text-ink/75">
                  For research-track contributions. Admitted to publish
                  reflections, research, and open letters. Affiliation is
                  optional but considered.
                </dd>
              </div>
              <div className="border-b border-ink/15 py-5">
                <dt className="text-[18px] font-bold tracking-[-0.01em]">Timeline</dt>
                <dd className="mt-1.5 text-[16px] leading-relaxed text-ink/75">
                  Reviewed manually. Expect a steward response by email
                  within a few days. There is no waitlist; decisions are
                  final but you may apply again with new context.
                </dd>
              </div>
            </dl>
          </aside>
          <div className="lg:col-span-7 lg:col-start-6 min-w-0">
            <ApplicationForm />
          </div>
        </div>
      </section>
    </div>
  );
}
