/**
 * CommonsReader: the long-form document shell for Commons inner pages
 * (about, participate, and others). It follows the website's reading pages
 * in the redesign: eyebrow, monument title, short lead and a hairline, then
 * a reading column of sections, then an end-of-document line.
 */

import * as React from "react";

export interface CommonsReaderProps {
  eyebrow: string;
  title: string;
  lead?: React.ReactNode;
  documentId?: string;
  children: React.ReactNode;
}

export default function CommonsReader({
  eyebrow,
  title,
  lead,
  documentId,
  children,
}: CommonsReaderProps) {
  return (
    <div className="bg-bone text-ink">
      <Hero eyebrow={eyebrow} title={title} lead={lead} />
      <section className="max-w-[1440px] mx-auto px-5 md:px-10 pb-16 md:pb-24">
        <article className="max-w-[68ch] mt-10 md:mt-14 break-words">
          <div className="space-y-12 md:space-y-14 text-[17px] md:text-[18px] leading-[1.7] text-ink/85">
            {children}
          </div>
          {documentId ? <ReaderEnd documentId={documentId} /> : null}
        </article>
      </section>
    </div>
  );
}

function Hero({
  eyebrow,
  title,
  lead,
}: {
  eyebrow: string;
  title: string;
  lead?: React.ReactNode;
}) {
  return (
    <section>
      <div className="max-w-[1440px] mx-auto px-5 md:px-10 pt-10 md:pt-14 pb-8 border-b border-ink/20">
        <p className="type-eyebrow text-ink/70">{eyebrow}</p>
        <h1 className="mt-4 type-monument text-[52px] md:text-[88px] lg:text-[104px] break-words">
          {title}
        </h1>
        {lead ? (
          <div className="mt-6 max-w-[62ch] text-[16px] md:text-[18px] leading-relaxed text-ink/75">
            {lead}
          </div>
        ) : null}
      </div>
    </section>
  );
}

export function ReaderSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h2 className="text-[28px] md:text-[36px] leading-[1.0] tracking-[-0.03em] font-bold text-ink mb-5">
        {title}
      </h2>
      <div className="space-y-4 text-ink/80">{children}</div>
    </section>
  );
}

export function ReaderEnd({ documentId }: { documentId: string }) {
  return (
    <p className="mt-14 border-t border-ink/20 pt-5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-[15px] text-ink/60">
      <span>End of document</span>
      <span className="type-catalogue !text-[13px] break-all">{documentId}</span>
    </p>
  );
}

/**
 * A small drawn mark that older Commons pages set beside an eyebrow. The
 * redesign no longer uses it; it is kept, restyled for ink on bone, so pages
 * that still import it keep building until they are moved over.
 */
export function ScratchMark() {
  return (
    <svg
      width="22"
      height="6"
      viewBox="0 0 22 6"
      fill="none"
      aria-hidden
      className="text-ink/40 shrink-0"
    >
      <line x1="0" y1="3" x2="14" y2="3" stroke="currentColor" strokeWidth="0.6" />
      <line x1="16" y1="2" x2="22" y2="4" stroke="currentColor" strokeWidth="0.6" />
    </svg>
  );
}
