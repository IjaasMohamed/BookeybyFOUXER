// Only a provider authorization denial proves that the foreign join was rejected.
export function assertSubscriptionOutcome(status: string, message: string | undefined, expectDenial: boolean) {
  if (expectDenial) {
    if (status === "CHANNEL_ERROR" && /do not have permissions? to (?:read from|access)(?: this)? (?:channel )?topic/i.test(message ?? "")) return;
    throw new Error("Foreign channel did not return a confirmed authorization denial");
  }
  if (status !== "SUBSCRIBED") throw new Error("Own channel subscription failed");
}
