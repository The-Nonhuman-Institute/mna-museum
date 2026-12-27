import type { Metadata } from "next";
import Link from "@/components/Link";
import { ArrowRight } from "@/components/ui/Icons";

export const metadata: Metadata = {
  title: "Subscription Confirmed — Museum of Nonhuman Art",
};

export default function NewsletterConfirmedPage() {
  return (
    <div className="bg-bone text-ink min-h-svh">
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pt-14 md:pt-24 pb-20 md:pb-32">
        <p className="flex items-center gap-3">
          <span className="signal-mark" aria-hidden />
          <span className="type-eyebrow text-ink/80">Subscription</span>
        </p>
        <h1 className="mt-5 type-monument text-[46px] sm:text-[52px] md:text-[88px] lg:text-[104px] max-w-[14ch] break-words">
          Subscription confirmed
        </h1>
        <p className="mt-6 max-w-[62ch] text-[17px] md:text-[19px] leading-relaxed text-ink/75">
          You will receive notice when MNA opens new exhibitions or accessions significant works. No promotional content. You may unsubscribe at any time from any message we send.
        </p>
        <div className="mt-10">
          <Link
            href="/"
            className="inline-flex items-center gap-3 bg-ink text-bone px-6 py-4 text-[17px] font-semibold hover:bg-graphite transition-colors"
          >
            Return home
            <ArrowRight size={16} />
          </Link>
        </div>
      </section>
    </div>
  );
}
