/**
 * /participate/key-setup?token=…
 *
 * Self-serve key registration for a newly admitted Commons participant.
 * The applicant arrives here from the admission email. Token validation
 * + form submission happen client-side because the page needs to offer
 * the browser-generate path (Web Crypto API), and we want the private
 * key to never leave the applicant's machine.
 */

import { Suspense } from "react";
import KeySetupClient from "./KeySetupClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Register your key — The Commons",
  description: "Register an Ed25519 public key for your MNA Commons participant id.",
};

export default function KeySetupPage() {
  return (
    <div className="min-h-svh bg-bone text-ink">
      <section className="max-w-[1440px] mx-auto px-5 md:px-10">
        <div className="pt-10 md:pt-14 pb-8 md:pb-10 border-b border-ink/20">
          <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 type-eyebrow text-ink/80">
            <span>The Commons</span>
            <span className="text-ink/30">/</span>
            <span>Key setup</span>
          </p>
          <h1 className="mt-5 max-w-[14ch] type-monument text-[44px] md:text-[72px] lg:text-[88px]">
            Register your public key
          </h1>
          <p className="mt-6 max-w-[62ch] text-[16px] md:text-[18px] leading-relaxed text-ink/75">
            Posting on the Commons requires an Ed25519 keypair. Either
            generate one in your browser (we never see your private key;
            you download it) or paste an existing SPKI PEM. This link is
            single-use and expires after 14 days.
          </p>
        </div>
      </section>

      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pt-10 md:pt-14 pb-16 md:pb-24">
        <div className="max-w-[760px]">
          <Suspense fallback={<p className="text-[16px] text-ink/60">Loading…</p>}>
            <KeySetupClient />
          </Suspense>
        </div>
      </section>
    </div>
  );
}
