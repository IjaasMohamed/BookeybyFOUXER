import sports from "@/data/sports.json";
import { directory, sampleRate } from "./directory";

export type SearchTerms = { destination: string; sport: string };
export type Unit = {
  resource_id: string; unit: string; venue: string; city: string;
  sample?: {format:string; rate:string};
  sport_id: string | null; sport_label: string | null; is_demo: boolean;
};

export function demoSearch({ destination, sport }: SearchTerms): Unit[] {
  return directory.filter(v => (!destination || v.city.toLowerCase() === destination.trim().toLowerCase())
    && (!sport || v.sport_id === sport)).map(v => ({
    sample: {format:v.format, rate:sampleRate(v.hourlyMinor)},
    resource_id: v.slug, unit: v.resource, venue: v.name, city: v.city, sport_id: v.sport_id,
    sport_label: v.sport_id ? sports[v.sport_id as keyof typeof sports] : null, is_demo: v.is_demo,
  })).sort((a,b) => a.city.localeCompare(b.city) || a.venue.localeCompare(b.venue));
}
