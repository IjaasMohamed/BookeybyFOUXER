import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

test("controlled guest mail transport passes throughout the no-network suite", () => {
  const script = fileURLToPath(new URL("../../scripts/test-preview-email.mjs", import.meta.url));
  const result = spawnSync(process.execPath, ["--test", script], {
    encoding: "utf8",
    timeout: 10_000,
    env: { ...process.env, NODE_TEST_CONTEXT: undefined },
  });
  expect(result.error).toBeUndefined();
  expect(result.status).toBe(0);
  expect(result.stdout).toMatch(/pass\s+3\b/);
});
