import { createHash, randomBytes } from "node:crypto";
export const hashApiKey = (key: string) =>
  createHash("sha256").update(key).digest("hex");
export function newApiKey() {
  const secret = "ayr_live_" + randomBytes(32).toString("hex");
  return { secret, hash: hashApiKey(secret), prefix: secret.slice(0, 16) };
}
export function bearerApiKey(header: string | null) {
  const match = /^Bearer (ayr_live_[a-f0-9]{64})$/i.exec(header || "");
  return match?.[1] || null;
}
