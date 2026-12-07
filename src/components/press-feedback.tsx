"use client";
import { useRef, type ReactNode } from "react";
import { useBookeyMotion } from "@/hooks/use-bookey-motion";

export function PressFeedback({ children }: { children: ReactNode }) {
  const element = useRef<HTMLSpanElement>(null);
  const reduced = useBookeyMotion();
  async function press() {
    if (reduced) return;
    const { playPress } = await import("./motion-features");
    if (element.current && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      playPress(element.current);
    }
  }
  return <span ref={element} className="press-feedback" onPointerDown={press}>{children}</span>;
}
