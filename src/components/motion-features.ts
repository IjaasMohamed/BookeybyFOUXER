import { animate } from "motion/react";

export function playPress(element: HTMLElement) {
  return animate(element, { transform: ["scale(1)", "scale(0.98)", "scale(1)"] }, { duration: 0.16 });
}
