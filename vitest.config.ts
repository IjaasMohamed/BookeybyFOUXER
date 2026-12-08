import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["tests/unit/**/*.test.{ts,tsx}"],
    coverage: {
      enabled: true, provider: "v8", include: ["src/lib/booking/*.ts", "src/app/api/{availability,bookings}/route.ts"],
      reportsDirectory: "artifacts/booking-coverage", reporter: ["text", "json-summary"],
      thresholds: { lines: 90 },
    },
  },
});
