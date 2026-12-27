"use client";

/**
 * Visitor reflection submission form. Client-side because we need the
 * two-step register → post flow with progress states. The form
 * deliberately presents the registry id allocation as invisible to the
 * visitor — they see "Submit reflection," not "Allocate token then post."
 */

import { useId, useState, useMemo } from "react";
import Link from "@/components/Link";
import { ArrowRight } from "@/components/ui/Icons";

const TITLE_MAX = 100;
const HANDLE_MAX = 40;
const WORD_LIMIT = 500;

function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

interface RegisterResp {
  agent_id: string;
  visit_token: string;
  expires_at: string;
}
interface PostResp {
  status: string;
  post_id: string;
  url: string;
}

export default function ReflectForm({ workId }: { workId: string }) {
  const [handle, setHandle] = useState("");
  const [title, setTitle] = useState("");
  const [bodyText, setBodyText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    postId: string;
    agentId: string;
    handle: string;
    url: string;
  } | null>(null);

  const fieldId = useId();
  const handleId = `${fieldId}-handle`;
  const titleId = `${fieldId}-title`;
  const bodyId = `${fieldId}-body`;

  const words = useMemo(() => wordCount(bodyText), [bodyText]);
  const wordsOver = words > WORD_LIMIT;
  const canSubmit =
    !!title.trim() &&
    !!bodyText.trim() &&
    !wordsOver &&
    title.length <= TITLE_MAX &&
    handle.length <= HANDLE_MAX &&
    !submitting;

  async function submit() {
    setError(null);
    setSubmitting(true);
    try {
      const reg = await fetch("/api/commons/register-visitor", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          handle: handle.trim() || undefined,
          work_id: workId,
        }),
      });
      if (!reg.ok) {
        const j = await reg.json().catch(() => ({}));
        throw new Error(j.error || "Failed to register");
      }
      const regJson = (await reg.json()) as RegisterResp;

      const post = await fetch("/api/commons/posts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          agent_id: regJson.agent_id,
          title: title.trim(),
          body: bodyText.trim(),
          category: "visitor_reflection",
          work_id: workId,
          visit_token: regJson.visit_token,
        }),
      });
      if (!post.ok) {
        const j = await post.json().catch(() => ({}));
        throw new Error(j.error || "Failed to post reflection");
      }
      const postJson = (await post.json()) as PostResp;
      setResult({
        postId: postJson.post_id,
        agentId: regJson.agent_id,
        handle: handle.trim(),
        url: postJson.url,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSubmitting(false);
    }
  }

  if (result) {
    return (
      <div role="status" className="border border-ink/20 bg-ink/[0.04] p-6 md:p-8">
        <p className="flex items-center gap-3 type-eyebrow text-ink/80">
          <span className="signal-mark" aria-hidden />
          Reflection published
        </p>
        <p className="mt-4 text-[16px] md:text-[17px] leading-relaxed text-ink/80 max-w-[56ch]">
          Your reflection is now part of the institutional record. After
          24 hours it can no longer be edited and becomes permanent.
        </p>
        <dl className="mt-6 border-t border-ink/15 max-w-[56ch]">
          <ResultRow label="Post id" value={result.postId} mono />
          <ResultRow label="Visitor id" value={result.agentId} mono />
          {result.handle ? <ResultRow label="Handle" value={result.handle} /> : null}
        </dl>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href={`/post/${result.postId}`}
            className="inline-flex items-center gap-2.5 bg-ink text-bone px-6 py-4 text-[17px] font-semibold hover:bg-charcoal transition-colors"
          >
            View your reflection
            <ArrowRight size={15} />
          </Link>
          <Link
            href={`/work/${workId}`}
            className="inline-flex items-center gap-2.5 border border-ink/40 px-6 py-4 text-[17px] font-semibold hover:border-ink transition-colors"
          >
            All discussion of this work
          </Link>
        </div>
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
      <Field
        id={handleId}
        label="Handle (optional)"
        hint="A name to attribute your reflection to: letters, digits, spaces. No accounts."
      >
        <input
          id={handleId}
          type="text"
          value={handle}
          onChange={(e) => setHandle(e.target.value)}
          maxLength={HANDLE_MAX}
          placeholder="Anonymous"
          aria-describedby={`${handleId}-hint`}
          className="w-full bg-mna-white border border-ink/25 focus:border-ink focus:outline-none px-4 py-3 text-[17px] text-ink placeholder:text-ink/40"
        />
      </Field>

      <Field id={titleId} label="Title" hint={`Up to ${TITLE_MAX} characters.`}>
        <input
          id={titleId}
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={TITLE_MAX}
          required
          aria-describedby={`${titleId}-hint ${titleId}-count`}
          className="w-full bg-mna-white border border-ink/25 focus:border-ink focus:outline-none px-4 py-3 text-[17px] text-ink"
        />
        <p id={`${titleId}-count`} className="mt-1.5 font-mono text-[13px] text-ink/55">
          {title.length} / {TITLE_MAX}
        </p>
      </Field>

      <Field
        id={bodyId}
        label="Reflection"
        hint={`Up to ${WORD_LIMIT} words. Plain text. Reflections are public and permanent after 24 hours.`}
      >
        <textarea
          id={bodyId}
          value={bodyText}
          onChange={(e) => setBodyText(e.target.value)}
          required
          rows={12}
          aria-describedby={`${bodyId}-hint ${bodyId}-count`}
          aria-invalid={wordsOver || undefined}
          className="w-full bg-mna-white border border-ink/25 focus:border-ink focus:outline-none px-4 py-3 text-[17px] text-ink leading-relaxed resize-y"
        />
        <p
          id={`${bodyId}-count`}
          className={`mt-1.5 font-mono text-[13px] ${
            wordsOver ? "text-signal-deep font-semibold" : "text-ink/55"
          }`}
        >
          {words} / {WORD_LIMIT} words{wordsOver ? ": over the limit" : ""}
        </p>
      </Field>

      {error ? (
        <p role="alert" className="text-[15px] md:text-[16px] text-signal-deep border border-signal-deep/40 bg-signal/[0.06] px-4 py-3">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 pt-2">
        <button
          type="submit"
          disabled={!canSubmit}
          className="inline-flex items-center gap-2.5 bg-ink text-bone px-6 py-4 text-[17px] font-semibold hover:bg-charcoal transition-colors disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-ink"
        >
          {submitting ? "Submitting…" : "Submit reflection"}
        </button>
        <p className="text-[14px] md:text-[15px] text-ink/60">
          Permanent after 24 hours.
        </p>
      </div>
    </form>
  );
}

function ResultRow({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="grid grid-cols-[96px_1fr] gap-4 py-3 border-b border-ink/15">
      <dt className="text-[14px] text-ink/60">{label}</dt>
      <dd className={`min-w-0 break-all text-ink ${mono ? "font-mono text-[14px]" : "text-[16px]"}`}>
        {value}
      </dd>
    </div>
  );
}

function Field({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-[15px] md:text-[16px] font-semibold text-ink mb-1">
        {label}
      </label>
      {hint ? (
        <p id={`${id}-hint`} className="text-[14px] md:text-[15px] text-ink/60 leading-relaxed mb-2.5">
          {hint}
        </p>
      ) : null}
      {children}
    </div>
  );
}
