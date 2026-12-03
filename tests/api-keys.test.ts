import { it, expect } from "vitest";
import { newApiKey, hashApiKey, bearerApiKey } from "../src/lib/api-key";
it("creates unique high entropy keys and stores only their digest", () => {
  const a = newApiKey(),
    b = newApiKey();
  expect(a.secret).toMatch(/^ayr_live_[a-f0-9]{64}$/);
  expect(a.secret).not.toBe(b.secret);
  expect(a.hash).toBe(hashApiKey(a.secret));
  expect(a.hash).toHaveLength(64);
  expect(a.prefix.length).toBeLessThan(a.secret.length);
  expect(bearerApiKey(`Bearer ${a.secret}`)).toBe(a.secret);
  expect(bearerApiKey(a.secret)).toBeNull();
  expect(bearerApiKey("Bearer invalid")).toBeNull();
});
