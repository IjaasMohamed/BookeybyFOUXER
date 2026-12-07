import { describe, expect, it } from "vitest";
import { bookey } from "@/lib/config";
import { cn } from "@/lib/utils";

describe("local foundation", () => {
  it("uses the Sri Lankan time zone and currency without hosted credentials", () => {
    expect(bookey.timeZone).toBe("Asia/Colombo");
    expect(bookey.currency).toBe("LKR");
  });

  it("merges conflicting utility classes for UI variants", () => {
    expect(cn("px-2", false, "px-4")).toBe("px-4");
  });
});
