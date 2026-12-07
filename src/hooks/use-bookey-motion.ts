"use client";
import { useSyncExternalStore } from "react";

const preference = "(prefers-reduced-motion: reduce)";
function subscribe(update: () => void) {
  const media = window.matchMedia(preference);
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}
export function useBookeyMotion() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(preference).matches, () => true);
}
