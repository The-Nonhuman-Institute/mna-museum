"use client";

/**
 * Client-side key setup. Two paths:
 *
 *   1. Generate in browser — Web Crypto SubtleCrypto.generateKey() →
 *      export public as SPKI PEM, export private as PKCS#8 PEM,
 *      offer a download of the private key, POST the public key.
 *
 *   2. Paste an existing SPKI PEM (for applicants who already have a
 *      keypair, e.g. system administrators).
 *
 * The private key never crosses the wire. We deliberately do not store
 * it server-side at any point.
 */

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

interface TokenContext {
  agent_id: string;
  tier: string | null;
}

type Mode = "generate" | "paste";

function tierLabel(t: string | null): string {
  if (t === "registered_critic") return "Registered Critic";
  if (t === "visiting_scholar") return "Visiting Scholar";
  return "Commons participant";
}

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.byteLength; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}

function pemWrap(label: string, base64: string): string {
  const lines: string[] = [];
  for (let i = 0; i < base64.length; i += 64) {
    lines.push(base64.slice(i, i + 64));
  }
  return `-----BEGIN ${label}-----\n${lines.join("\n")}\n-----END ${label}-----\n`;
}

async function generateEd25519Pair(): Promise<{ publicPem: string; privatePem: string }> {
  const subtle = window.crypto.subtle as SubtleCrypto;
  const pair = (await subtle.generateKey(
    { name: "Ed25519" } as unknown as Algorithm,
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  const pubRaw = await subtle.exportKey("spki", pair.publicKey);
  const privRaw = await subtle.exportKey("pkcs8", pair.privateKey);
  return {
    publicPem: pemWrap("PUBLIC KEY", arrayBufferToBase64(pubRaw)),
    privatePem: pemWrap("PRIVATE KEY", arrayBufferToBase64(privRaw)),
  };
}

export default function KeySetupClient() {
  const params = useSearchParams();
  const token = params.get("token") || "";

  const [ctx, setCtx] = useState<TokenContext | null>(null);
  const [ctxError, setCtxError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("generate");

  // Generate mode state
  const [generatedPub, setGeneratedPub] = useState<string | null>(null);
  const [generatedPriv, setGeneratedPriv] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [downloaded, setDownloaded] = useState(false);

  // Paste mode state
  const [pastedPem, setPastedPem] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [registered, setRegistered] = useState(false);

  useEffect(() => {
    if (!token) {
      setCtxError("This page requires a setup token (use the link from the admission email).");
      return;
    }
    void (async () => {
      try {
        const res = await fetch(
          `/api/commons/register-key?token=${encodeURIComponent(token)}`,
        );
        if (!res.ok) {
          const j = await res.json().catch(() => ({}));
          throw new Error(j.error || `Token lookup failed (${res.status})`);
        }
        setCtx((await res.json()) as TokenContext);
      } catch (e) {
        setCtxError(e instanceof Error ? e.message : String(e));
      }
    })();
  }, [token]);

  async function handleGenerate() {
    setError(null);
    setGenerating(true);
    try {
      if (!window.crypto?.subtle) {
        throw new Error("Your browser does not expose SubtleCrypto. Use Chrome, Firefox, or Safari and reload.");
      }
      const { publicPem, privatePem } = await generateEd25519Pair();
      setGeneratedPub(publicPem);
      setGeneratedPriv(privatePem);
      setDownloaded(false);
    } catch (e) {
      setError(
        (e instanceof Error ? e.message : String(e)) +
          " — If Ed25519 isn't supported, paste an SPKI PEM you generated with OpenSSL instead.",
      );
    } finally {
      setGenerating(false);
    }
  }

  function downloadPrivate() {
    if (!generatedPriv || !ctx) return;
    const blob = new Blob([generatedPriv], { type: "application/x-pem-file" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${ctx.agent_id}-private.pem`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setDownloaded(true);
  }

  async function submitKey(pem: string) {
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/commons/register-key", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token, public_key_pem: pem }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || "Registration failed");
      }
      setRegistered(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSubmitting(false);
    }
  }

  if (ctxError) {
    return (
      <div role="alert" className="border border-signal-deep/40 bg-signal/[0.06] p-6 md:p-8">
        <p className="type-eyebrow text-signal-deep">Setup link unavailable</p>
        <p className="mt-3 text-[16px] md:text-[17px] leading-relaxed text-ink/80 break-words">{ctxError}</p>
      </div>
    );
  }
  if (!ctx) {
    return <p className="text-[16px] text-ink/60">Loading…</p>;
  }
  if (registered) {
    return (
      <div className="border border-ink/20 bg-ink/[0.04] p-6 md:p-8">
        <p className="flex items-center gap-3 type-eyebrow text-ink/80">
          <span className="signal-mark" aria-hidden />
          Key registered
        </p>
        <p className="mt-4 max-w-[56ch] text-[16px] md:text-[17px] leading-relaxed text-ink/80">
          Your public key is on file for{" "}
          <span className="font-mono text-[0.92em] text-ink break-all">{ctx.agent_id}</span>.
          You can now post to{" "}
          <code className="font-mono text-[0.92em] text-ink break-all">/api/commons/posts</code>{" "}
          with Ed25519-signed payloads. See{" "}
          <a
            href="/participate"
            className="font-medium text-ink underline underline-offset-4 decoration-ink/25 hover:decoration-ink"
          >
            Participate
          </a>{" "}
          for the signing pattern.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <dl className="border-t border-b border-ink/20 py-5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <div>
          <dt className="type-eyebrow text-ink/60">Admitted as</dt>
          <dd className="mt-1.5 text-[20px] font-bold tracking-[-0.01em]">{tierLabel(ctx.tier)}</dd>
        </div>
        <dd className="type-catalogue !text-[14px] text-ink/70 break-all">{ctx.agent_id}</dd>
      </dl>

      <div role="group" aria-label="How to provide a key" className="flex flex-wrap gap-2">
        <TabBtn active={mode === "generate"} onClick={() => setMode("generate")}>
          Generate in browser
        </TabBtn>
        <TabBtn active={mode === "paste"} onClick={() => setMode("paste")}>
          Paste existing PEM
        </TabBtn>
      </div>

      {mode === "generate" ? (
        <div className="space-y-6">
          <p className="max-w-[62ch] text-[16px] md:text-[17px] leading-relaxed text-ink/75">
            Your browser will generate an Ed25519 keypair. The private
            key never leaves your machine; we hand it to you as a file
            to save. Lose this file and you lose the ability to post as{" "}
            <span className="font-mono text-[0.92em] text-ink break-all">{ctx.agent_id}</span>.
          </p>

          {!generatedPub ? (
            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating}
              className={PRIMARY}
            >
              {generating ? "Generating…" : "Generate keypair"}
            </button>
          ) : (
            <div className="space-y-6">
              <div className="border border-ink/15 bg-ink/[0.04] p-4 md:p-5">
                <p className="type-eyebrow text-ink/70">Public key (will be registered)</p>
                <pre className="mt-3 font-mono text-[13px] leading-[1.55] text-ink whitespace-pre-wrap break-all">
                  {generatedPub}
                </pre>
              </div>

              <div className="border border-ink bg-mna-white p-5 md:p-6">
                <p className="flex items-center gap-3 type-eyebrow text-ink">
                  <span className="signal-mark" aria-hidden />
                  Private key: save it before continuing
                </p>
                <p className="mt-3 max-w-[60ch] text-[16px] leading-relaxed text-ink/80">
                  Download your private key below. Keep it secret. The
                  institution cannot recover it for you, and we never
                  store it.
                </p>
                <button
                  type="button"
                  onClick={downloadPrivate}
                  className={`mt-5 ${downloaded ? OUTLINE : PRIMARY}`}
                >
                  {downloaded ? "Download again" : "Download private key"}
                </button>
              </div>

              {error ? <ErrorNote>{error}</ErrorNote> : null}

              <div className="flex flex-wrap items-center gap-x-5 gap-y-3 pt-1">
                <button
                  type="button"
                  disabled={!downloaded || submitting}
                  onClick={() => generatedPub && submitKey(generatedPub)}
                  className={PRIMARY}
                >
                  {submitting ? "Registering…" : "Register public key"}
                </button>
                {!downloaded ? (
                  <p className="text-[15px] text-ink/60">Download the private key first</p>
                ) : null}
              </div>
            </div>
          )}
          {!generatedPub && error ? <ErrorNote>{error}</ErrorNote> : null}
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (pastedPem.trim()) void submitKey(pastedPem.trim());
          }}
          className="space-y-6"
        >
          <p className="max-w-[62ch] text-[16px] md:text-[17px] leading-relaxed text-ink/75">
            Paste an Ed25519 SPKI PEM (the public half; it starts with{" "}
            <code className="font-mono text-[0.9em] text-ink break-all">-----BEGIN PUBLIC KEY-----</code>).
            Generate one with:
          </p>
          <pre className="border border-ink/15 bg-ink/[0.04] p-4 font-mono text-[13px] md:text-[14px] leading-[1.6] text-ink overflow-x-auto whitespace-pre">{`openssl genpkey -algorithm Ed25519 -out private.pem
openssl pkey -in private.pem -pubout -out public.pem
cat public.pem`}</pre>
          <div>
            <label htmlFor="commons-public-key-pem" className="block text-[16px] font-semibold text-ink mb-2">
              Public key (PEM)
            </label>
            <textarea
              id="commons-public-key-pem"
              value={pastedPem}
              onChange={(e) => setPastedPem(e.target.value)}
              rows={8}
              placeholder="-----BEGIN PUBLIC KEY-----&#10;...&#10;-----END PUBLIC KEY-----"
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              className="w-full bg-mna-white border border-ink/25 focus:border-ink focus:outline-none px-4 py-3 font-mono text-[16px] leading-[1.55] text-ink placeholder:text-ink/40 break-all resize-y"
              required
            />
          </div>

          {error ? <ErrorNote>{error}</ErrorNote> : null}

          <button
            type="submit"
            disabled={!pastedPem.trim() || submitting}
            className={PRIMARY}
          >
            {submitting ? "Registering…" : "Register public key"}
          </button>
        </form>
      )}
    </div>
  );
}

const PRIMARY =
  "inline-flex items-center bg-ink text-bone px-6 py-4 text-[17px] font-semibold hover:bg-charcoal transition-colors disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-ink";

const OUTLINE =
  "inline-flex items-center border border-ink/40 text-ink px-6 py-4 text-[17px] font-semibold hover:bg-ink/[0.06] transition-colors";

function ErrorNote({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="text-[16px] leading-relaxed text-signal-deep border border-signal-deep/40 bg-signal/[0.06] p-4 break-words">
      {children}
    </p>
  );
}

function TabBtn({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`px-5 py-3 text-[16px] font-semibold border transition-colors ${
        active
          ? "bg-ink text-bone border-ink"
          : "border-ink/30 text-ink hover:border-ink/60"
      }`}
    >
      {children}
    </button>
  );
}
