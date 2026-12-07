import { renderToStaticMarkup as render } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Button, Card, Input, Skeleton, SlotStatus, buttonVariants } from "@/components/ui/primitives";
import { directory, sampleRate } from "@/lib/directory";

describe("Bookey components", () => {
  it("applies the primary token by default and keeps the quiet variant distinct", () => {
    expect(buttonVariants()).toContain("button-primary");
    expect(buttonVariants({ variant: "quiet" })).toBe("button button-quiet");
  });
  it("exposes disabled buttons and invalid inputs to assistive technology", () => {
    expect(render(<Button disabled>Continue</Button>)).toMatch(/<button[^>]+disabled=""/);
    const input = render(<Input aria-label="City" aria-invalid="true" />);
    expect(input).toContain('aria-label="City"');
    expect(input).toContain('aria-invalid="true"');
  });
  it("uses a native disclosure for cards", () => {
    expect(render(<Card><summary>Court details</summary></Card>)).toContain("<summary>Court details</summary>");
  });
  it.each(["available", "held", "closed"] as const)("communicates %s in text", state => {
    expect(render(<SlotStatus state={state} />)).toContain(">" + state[0].toUpperCase() + state.slice(1) + "<");
  });
  it("hides decorative loading placeholders from the accessibility tree", () => {
    expect(render(<Skeleton />)).toContain('aria-hidden="true"');
  });
  it("provides five distinct public sample cities and formats LKR minor units", () => {
    expect(new Set(directory.map(v => v.city)).size).toBe(5);
    expect(sampleRate(450050)).toBe("LKR 4,500.50");
  });
});
