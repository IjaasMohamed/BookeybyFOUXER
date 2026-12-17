import { animate } from "motion/mini";

const rest = "translateX(0)";
const effects = {
  press: ["scale(1)", "scale(.98)", "scale(1)"],
  drawer: ["translateY(8px)", rest],
  counter: ["translateY(3px)", rest],
  notice: ["scale(.97)", "scale(1)"],
  tier: ["scale(.94)", "scale(1.04)", "scale(1)"],
  kick: ["translate(-26px,4px) rotate(-80deg)", "translate(-12px,-5px) rotate(-36deg)", rest],
  roll: ["translateX(-24px) rotate(-110deg)", rest],
  ripple: ["scale(.55)", "scale(1.1)", "scale(1)"],
  pixels: ["translateY(4px)", "translateY(-2px)", rest],
  shuttle: ["translate(-20px,6px) rotate(-30deg)", "translate(-8px,-3px)", rest],
  bounce: ["translate(-19px,-8px)", "translate(-9px,5px)", rest],
  dice: ["rotate(-20deg)", "rotate(5deg)", rest],
};
export type Effect = keyof typeof effects;
const durations: Partial<Record<Effect, number>> = {
  press: .16, drawer: .2, counter: .18, notice: .22, tier: .28,
};

export function playFeedback(element: Element, effect: Effect) {
  const transform = effects[effect];
  const opacity = effect === "pixels" || effect === "ripple" ? [.48, 1, .9] : undefined;
  return animate(element, opacity ? {transform, opacity} : {transform},
    { duration: durations[effect] ?? .9, ease: "easeOut" });
}
