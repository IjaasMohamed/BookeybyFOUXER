import { describe, expect, it } from "vitest";
import { assertSubscriptionOutcome } from "../../scripts/hosted-channel-check";

describe("hosted private-channel subscription evidence", () => {
  it("fails immediately on a successful foreign join, even before any event", () => {
    expect(() => assertSubscriptionOutcome("SUBSCRIBED", undefined, true)).toThrow();
  });
  it("accepts the provider's explicit topic denial for a foreign join only", () => {
    const reason = "You do not have permissions to read from this Channel topic";
    expect(() => assertSubscriptionOutcome("CHANNEL_ERROR", reason, true)).not.toThrow();
    expect(() => assertSubscriptionOutcome("CHANNEL_ERROR", reason, false)).toThrow();
  });
  it.each([
    ["TIMED_OUT", ""],
    ["CLOSED", ""],
    ["CHANNEL_ERROR", "Connection lost to private channel"],
    ["CHANNEL_ERROR", "JWT expired"],
  ])("treats %s %s as inconclusive", (status, reason) => {
    expect(() => assertSubscriptionOutcome(status, reason, true)).toThrow();
  });
  it("requires a positive join for each own channel", () => {
    expect(() => assertSubscriptionOutcome("SUBSCRIBED", undefined, false)).not.toThrow();
    expect(() => assertSubscriptionOutcome("TIMED_OUT", undefined, false)).toThrow();
  });
});
