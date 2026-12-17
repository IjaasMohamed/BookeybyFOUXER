import drafts from "./drafts.json";
import type english from "./english.json";

export type Locale = "en" | "si" | "ta";
export type Message = keyof typeof english;
export type Draft = keyof typeof drafts;
const catalogue: Record<Draft, readonly string[]> = drafts;
export const language = (value?: string): Locale => value === "si" || value === "ta" ? value : "en";

export const dateLocale = (locale: Locale) => ({en:"en-GB",si:"si-LK",ta:"ta-LK"})[locale];

export function phrase(locale: Locale, source: string) {
  const key = source.trim();
  if (locale === "en" || !Object.hasOwn(drafts,key)) return source;
  return source.replace(key, () => catalogue[key as Draft][locale === "si" ? 0 : 1]);
}

export function matches(locale: Locale, count: number) {
  if (!Number.isSafeInteger(count) || count < 0) throw RangeError("Invalid inventory count");
  const pattern = count === 1 ? "{count} matching unit" : "{count} matching units";
  return phrase(locale,pattern).replace("{count}",String(count));
}

export function countdown(locale: Locale, left: number) {
  if (!Number.isSafeInteger(left) || left < 0) throw RangeError("Invalid remaining time");
  return phrase(locale,"{minutes}m {seconds}s remaining")
    .replace("{minutes}", String(Math.floor(left/60))).replace("{seconds}", String(left%60));
}

export function displayError(message:string) {
  return /^[a-z][a-z0-9_]*$/.test(message) ? "Request unsuccessful" : message;
}
