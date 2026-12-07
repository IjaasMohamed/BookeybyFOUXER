import { z } from "zod";

const localConfig = z.object({
  name: z.string().min(1),
  timeZone: z.literal("Asia/Colombo"),
  currency: z.literal("LKR"),
});

export const bookey = localConfig.parse({
  name: "Bookey by FOUXER",
  timeZone: "Asia/Colombo",
  currency: "LKR",
});
