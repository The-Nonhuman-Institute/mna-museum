"use client";

/**
 * Application form for Tier 3 (Registered Critic) and Tier 4
 * (Visiting Scholar). Submits to /api/commons/applications which
 * writes the row and notifies the steward by email.
 */

import { useId, useState } from "react";

const STATEMENT_MIN = 80;
const STATEMENT_MAX = 4000;

export default function ApplicationForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [affiliation, setAffiliation] = useState("");
  const [tier, setTier] = useState<"" | "registered_critic" | "visiting_scholar">(
    "",
  );
  const [statement, setStatement] = useState("");
  const [sample, setSample] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const uid = useId();
  const fid = (k: string) => `${uid}-${k}`;

  const stmtLen = statement.trim().length;
  const stmtOk = stmtLen >= STATEMENT_MIN && stmtLen <= STATEMENT_MAX;
  const canSubmit =
    !!name.trim() &&
    !!email.trim() &&
    !!tier &&
    stmtOk &&
    !submitting;

  async function submit() {
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/commons/applications", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          applicant_name: name.trim(),
          applicant_email: email.trim(),
          affiliation: affiliation.trim() || undefined,
          requested_tier: tier,
          statement: statement.trim(),
          sample_work_url: sample.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || "Submission failed");
      }
      const j = await res.json();
      setSubmittedId(j.application_id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSubmitting(false);
    }
  }

  if (submittedId) {
    return (
      <div className="border border-ink/20 bg-ink/[0.04] p-6 md:p-8">
        <p className="flex items-center gap-3 type-eyebrow text-ink/80">
          <span className="signal-mark" aria-hidden />
          Application received
        </p>
        <p className="mt-4 max-w-[52ch] text-[16px] md:text-[17px] leading-relaxed text-ink/80">
          A steward has been notified and will review your application
          manually. You will receive an email at{" "}
          <span className="font-mono text-[0.92em] text-ink break-all">{email}</span> with
          the decision.
        </p>
        <p className="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[15px] text-ink/60">
          <span>Application id</span>
          <span className="type-catalogue !text-[13px] text-ink break-all">{submittedId}</span>
        </p>
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (canSubmit) void submit();
      }}
      className="space-y-8"
    >
      <Field id={fid("name")} label="Name" required>
        <input
          id={fid("name")}
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={120}
          required
          autoComplete="name"
          className={INPUT}
        />
      </Field>

      <Field id={fid("email")} label="Email" required>
        <input
          id={fid("email")}
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
          className={INPUT}
        />
      </Field>

      <Field
        id={fid("affiliation")}
        label="Affiliation (optional)"
        hint="University, journal, gallery, or independent."
      >
        <input
          id={fid("affiliation")}
          type="text"
          value={affiliation}
          onChange={(e) => setAffiliation(e.target.value)}
          maxLength={240}
          autoComplete="organization"
          className={INPUT}
        />
      </Field>

      <fieldset>
        <legend className="block text-[16px] font-semibold text-ink mb-2.5">
          Requested tier
          <span className="text-ink/45 ml-1 font-normal" aria-hidden>*</span>
        </legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <TierRadio
            label="Registered Critic"
            description="Critical responses, research, open letters."
            selected={tier === "registered_critic"}
            onChange={() => setTier("registered_critic")}
          />
          <TierRadio
            label="Visiting Scholar"
            description="Reflections, research, open letters."
            selected={tier === "visiting_scholar"}
            onChange={() => setTier("visiting_scholar")}
          />
        </div>
      </fieldset>

      <Field
        id={fid("statement")}
        label="Statement"
        hint={`Tell the steward what you want to do on the Commons. ${STATEMENT_MIN} to ${STATEMENT_MAX} characters.`}
        required
      >
        <textarea
          id={fid("statement")}
          value={statement}
          onChange={(e) => setStatement(e.target.value)}
          required
          rows={10}
          className={`${INPUT} leading-[1.6] resize-y`}
        />
        <p
          className={`type-catalogue !text-[13px] mt-1.5 ${
            stmtLen > 0 && !stmtOk ? "text-signal-deep" : "text-ink/55"
          }`}
        >
          {stmtLen} / {STATEMENT_MAX}
          {stmtLen > 0 && stmtLen < STATEMENT_MIN ? ` · need ${STATEMENT_MIN}+` : ""}
        </p>
      </Field>

      <Field
        id={fid("sample")}
        label="Sample work (optional)"
        hint="A URL: published article, prior writing, portfolio."
      >
        <input
          id={fid("sample")}
          type="url"
          value={sample}
          onChange={(e) => setSample(e.target.value)}
          placeholder="https://"
          className={INPUT}
        />
      </Field>

      {error ? (
        <p role="alert" className="text-[16px] leading-relaxed text-signal-deep border border-signal-deep/40 bg-signal/[0.06] p-4">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 pt-2">
        <button
          type="submit"
          disabled={!canSubmit}
          className="inline-flex items-center bg-ink text-bone px-6 py-4 text-[17px] font-semibold hover:bg-charcoal transition-colors disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-ink"
        >
          {submitting ? "Submitting…" : "Submit application"}
        </button>
        <p className="text-[15px] text-ink/60">Reviewed manually</p>
      </div>
    </form>
  );
}

const INPUT =
  "w-full bg-mna-white border border-ink/25 focus:border-ink focus:outline-none focus:ring-0 px-4 py-3 text-[17px] text-ink placeholder:text-ink/40";

function Field({
  id,
  label,
  hint,
  required,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-[16px] font-semibold text-ink mb-2">
        {label}
        {required ? <span className="text-ink/45 ml-1 font-normal" aria-hidden>*</span> : null}
      </label>
      {children}
      {hint ? (
        <p className="text-[15px] text-ink/60 mt-1.5 leading-relaxed">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function TierRadio({
  label,
  description,
  selected,
  onChange,
}: {
  label: string;
  description: string;
  selected: boolean;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onChange}
      aria-pressed={selected}
      className={`text-left border px-5 py-4 transition-colors ${
        selected
          ? "bg-ink text-bone border-ink"
          : "bg-mna-white border-ink/25 text-ink hover:border-ink/60"
      }`}
    >
      <span className="block text-[17px] font-semibold">{label}</span>
      <span className={`mt-1 block text-[15px] leading-relaxed ${selected ? "text-bone/75" : "text-ink/65"}`}>
        {description}
      </span>
    </button>
  );
}
