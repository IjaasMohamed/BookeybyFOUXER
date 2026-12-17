"use client";
import { type ReactNode } from "react";
import { usePress } from "@/hooks/use-bookey-motion";

export function PressFeedback({ children }: { children: ReactNode }) {
  const feedback = usePress<HTMLSpanElement>();
  return <span {...feedback} className="press-feedback">{children}</span>;
}
