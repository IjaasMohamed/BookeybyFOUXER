// Server-only preview transport. Production/customer delivery is deliberately disabled.
export interface GuestEmailProvider {
  accepts(email: string): boolean;
  deliver(id: string, email: string, code: string): Promise<void>;
}

export const pilotEmailBindings = [
  "BOOKEY_EMAIL_RESEND_API_KEY",
  "BOOKEY_EMAIL_FROM",
  "BOOKEY_EMAIL_PREVIEW_RECIPIENT",
] as const;

const address = /^[A-Za-z0-9.!#$%&'*+/=?^_{|}~-]{1,64}@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/;
const challengeId = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const validAddress = (value: string) =>
  value.length <= 254 && address.test(value) && !value.toLowerCase().endsWith(".invalid");

export function previewEmailProvider(
  env: Readonly<Record<string, string | undefined>>,
  send: typeof fetch = fetch,
): GuestEmailProvider | null {
  if (env.BOOKEY_EMAIL_PROVIDER !== "resend-preview" ||
      env.VERCEL !== "1" || env.VERCEL_ENV !== "preview" || env.BOOKEY_MOCK_MAILBOX) return null;

  const key = env.BOOKEY_EMAIL_RESEND_API_KEY;
  const from = env.BOOKEY_EMAIL_FROM;
  const recipient = env.BOOKEY_EMAIL_PREVIEW_RECIPIENT?.toLowerCase();
  if (!key || !/^re_[A-Za-z0-9_-]+$/.test(key) ||
      !from || !validAddress(from) || !recipient || !validAddress(recipient)) return null;

  const accepts = (email: string) => email === recipient;
  return {
    accepts,
    async deliver(id, email, code) {
      if (!accepts(email) || !challengeId.test(id) || !/^\d{6}$/.test(code)) {
        throw new Error("verification_unavailable");
      }
      try {
        const response = await send("https://api.resend.com/emails", {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(5000),
          headers: {
            Authorization: "Bearer " + key,
            "Content-Type": "application/json",
            "Idempotency-Key": "bookey-guest-code/" + id,
          },
          body: JSON.stringify({
            from: "Bookey <" + from + ">",
            to: [email],
            subject: "Your Bookey verification code",
            text: "Your Bookey verification code is " + code +
              ". It expires in five minutes. If you did not request it, ignore this email.",
          }),
        });
        if (!response.ok) throw new Error("verification_unavailable");
        const receipt: unknown = await response.json();
        if (!receipt || typeof receipt !== "object" ||
            !("id" in receipt) || typeof receipt.id !== "string" || !receipt.id) {
          throw new Error("verification_unavailable");
        }
      } catch {
        // Never log provider bodies, recipient, OTP or API key. Keep the DB resend policy.
        throw new Error("verification_unavailable");
      }
    },
  };
}
