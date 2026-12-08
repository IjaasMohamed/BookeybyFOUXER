import venues from "@/data/venues.json";
import { z } from "zod";

const venue = z.object({
  is_demo: z.literal(true),
  slug: z.string().min(1), name: z.string().min(1), city: z.string().min(1),
  sport_id: z.string().nullable(), kind: z.enum(["gaming", "futsal"]), resource: z.string().min(1),
  format: z.string().min(1), hourlyMinor: z.number().int().positive(),
});
export const directory = venue.array().parse(venues);
export type Venue = z.infer<typeof venue>;
export function sampleRate(minor: number) {
  return "LKR " + new Intl.NumberFormat("en-LK", { minimumFractionDigits: minor % 100 === 0 ? 0 : 2, maximumFractionDigits: 2 }).format(minor / 100);
}
