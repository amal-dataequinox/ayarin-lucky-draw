import { lookup } from "node:dns/promises";
import { request } from "node:https";
import { createHmac } from "node:crypto";
import ipaddr from "ipaddr.js";
export function validateWebhookURL(
  raw: string,
  allowed = process.env.WEBHOOK_ALLOWED_HOSTS || "",
) {
  const u = new URL(raw);
  const hosts = allowed
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (
    u.protocol !== "https:" ||
    u.username ||
    u.password ||
    u.hash ||
    (u.port && u.port !== "443") ||
    !hosts.includes(u.hostname.toLowerCase())
  )
    throw Error(
      "Webhook requires HTTPS and a hostname in WEBHOOK_ALLOWED_HOSTS",
    );
  return u;
}
export function publicAddress(ip: string) {
  let address = ipaddr.parse(ip);
  if (
    address.kind() === "ipv6" &&
    (address as ipaddr.IPv6).isIPv4MappedAddress()
  )
    address = (address as ipaddr.IPv6).toIPv4Address();
  return address.range() === "unicast";
}
export function signature(secret: string, timestamp: string, payload: string) {
  return createHmac("sha256", secret)
    .update(`${timestamp}.${payload}`)
    .digest("hex");
}
export async function sendWebhook(
  url: string,
  secret: string,
  eventId: string,
  payload: string,
) {
  const u = validateWebhookURL(url),
    records = await lookup(u.hostname, { all: true });
  if (!records.length || records.some((r) => !publicAddress(r.address)))
    throw Error("Destination must resolve exclusively to public addresses");
  const pinned = records[0],
    timestamp = Math.floor(Date.now() / 1000).toString();
  await new Promise<void>((resolve, reject) => {
    const req = request(
      u,
      {
        method: "POST",
        family: pinned.family,
        lookup: (_host, _options, cb) =>
          cb(null, pinned.address, pinned.family),
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(payload),
          "X-Ayarin-Event-Id": eventId,
          "X-Ayarin-Timestamp": timestamp,
          "X-Ayarin-Signature": "v1=" + signature(secret, timestamp, payload),
        },
      },
      (res) => {
        res.resume();
        if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300)
          resolve();
        else reject(Error(`HTTP ${res.statusCode}`));
      },
    );
    const timer = setTimeout(
      () => req.destroy(Error("Webhook timed out")),
      8000,
    );
    req.on("close", () => clearTimeout(timer));
    req.on("error", reject);
    req.end(payload);
  });
}
