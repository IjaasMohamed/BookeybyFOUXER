import { company } from "@/config/company";
import { z } from "zod";

const localConfig = z.object({
  name: z.string().min(1),
  timeZone: z.literal("Asia/Colombo"),
  currency: z.literal("LKR"),
});

export const bookey = localConfig.parse({
  name: company.brandName,
  timeZone: "Asia/Colombo",
  currency: "LKR",
});
