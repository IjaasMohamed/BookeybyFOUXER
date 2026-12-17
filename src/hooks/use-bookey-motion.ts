"use client";
import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import type { Effect, playFeedback } from "@/components/motion-features";

const preference = "(prefers-reduced-motion: reduce)";
function subscribe(update: () => void) {
  const media = window.matchMedia(preference);
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}
export function useBookeyMotion() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(preference).matches, () => true);
}

// A trigger is consumed even in reduced mode. Restoring motion must never replay a milestone.
export function useFeedback<T extends Element>(ref: RefObject<T | null>, effect: Effect, trigger: string | number | boolean = true) {
  const initial = useRef(true);
  useEffect(() => {
    const first = initial.current;
    initial.current = false;
    if (first && effect === "counter") return;
    const element = ref.current;
    const media = window.matchMedia(preference);
    if (!element || !trigger || media.matches || !window.IntersectionObserver) return;
    let visible = false, loading = false, stopped = false;
    const started = performance.now();
    let animation: ReturnType<typeof playFeedback> | undefined;
    function stop() {
      stopped = true;
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
      media.removeEventListener("change", stop);
      animation?.cancel();
    }
    function update() {
      if (stopped || !element) return;
      if (!visible || document.hidden) {
        animation?.pause();
      } else if (animation) {
        animation.play();
      } else if (!loading) {
        loading = true;
        void import("@/components/motion-features").then(({playFeedback}) => {
          loading = false;
          if (stopped || media.matches || !visible || document.hidden) return;
          // Never play late feedback on a control whose operation may already be over.
          if (["press", "drawer", "notice", "counter"].includes(effect) && performance.now() - started > (effect === "press" ? 120 : 300)) return stop();
          animation = playFeedback(element, effect);
          void animation.finished.then(stop, stop);
        }).catch(stop);
      }
    }
    const observer = new IntersectionObserver(entries => {
      visible = entries[entries.length - 1].isIntersecting;
      update();
    });
    observer.observe(element);
    document.addEventListener("visibilitychange", update);
    media.addEventListener("change", stop);
    return stop;
  }, [ref, effect, trigger]);
}

export function useDrawerFeedback(ref: RefObject<HTMLDialogElement | null>, busy = false) {
  useFeedback(ref, "drawer");
  useEffect(() => {
    if (busy) ref.current?.querySelector("h2")?.focus({preventScroll:true});
  }, [busy, ref]);
}

export function usePress<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const reduced = useBookeyMotion();
  const [count, setCount] = useState(0);
  useFeedback(ref, "press", count);
  const press = () => { if (!reduced) setCount(n => n + 1); };
  return {ref, onPointerDown: press, onKeyDown: (event: React.KeyboardEvent) => {
    if (!event.repeat && (event.key === "Enter" || event.key === " ")) press();
  }};
}
