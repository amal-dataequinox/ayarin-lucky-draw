import { describe, it, expect } from "vitest";
import { validateAnswers, campaignSchema, csv } from "../src/lib/validation";
import { defaultFields, defaultTemplate } from "../src/lib/types";
import {
  publicAddress,
  validateWebhookURL,
  signature,
} from "../src/lib/webhook";
import { couponImage } from "../src/lib/coupon";
import sharp from "sharp";
import jsQR from "jsqr";
import { couponForeground } from "../src/lib/color";
describe("Entry validation", () => {
  it("normalizes identity and rejects invalid email", () => {
    expect(
      validateAnswers(defaultFields, {
        name: " Test ",
        email: "TEST@example.com",
      }),
    ).toMatchObject({ name: "Test", email: "test@example.com" });
    expect(() =>
      validateAnswers(defaultFields, { name: "Test", email: "bad" }),
    ).toThrow();
  });
  it("enforces conditional required fields only when visible", () => {
    const fields = [
      ...defaultFields,
      {
        id: "store",
        label: "Store",
        type: "text" as const,
        required: true,
        condition: { field: "name", value: "Retail" },
      },
    ];
    expect(() =>
      validateAnswers(fields, { name: "Other", email: "x@example.com" }),
    ).not.toThrow();
    expect(() =>
      validateAnswers(fields, { name: "Retail", email: "x@example.com" }),
    ).toThrow("Store is required");
  });
  it("rejects fabricated select values and unchecked mandatory consent", () => {
    expect(() =>
      validateAnswers(
        [
          {
            id: "x",
            label: "Choice",
            type: "select",
            required: true,
            options: ["A"],
          },
        ],
        { x: "B" },
      ),
    ).toThrow();
    expect(() =>
      validateAnswers(
        [{ id: "x", label: "Consent", type: "checkbox", required: true }],
        { x: "true" },
      ),
    ).toThrow();
  });
  it("neutralizes spreadsheet formulas", () => {
    expect(csv([{ value: '=HYPERLINK("bad")' }])).toContain("'=HYPERLINK");
  });
});
describe("Webhook security", () => {
  it.each([
    "127.0.0.1",
    "10.0.0.1",
    "169.254.169.254",
    "192.168.1.1",
    "::1",
    "fc00::1",
    "::ffff:127.0.0.1",
  ])("blocks nonpublic IP %s", (ip) => expect(publicAddress(ip)).toBe(false));
  it("accepts public addresses", () =>
    expect(publicAddress("8.8.8.8")).toBe(true));
  it("requires an exact allowed HTTPS hostname", () => {
    expect(() =>
      validateWebhookURL("http://api.example.com/hook", "api.example.com"),
    ).toThrow();
    expect(() =>
      validateWebhookURL(
        "https://api.example.com.evil.test/hook",
        "api.example.com",
      ),
    ).toThrow();
    expect(() =>
      validateWebhookURL("https://api.example.com/hook", "api.example.com"),
    ).not.toThrow();
  });
  it("signs exact raw body and timestamp", () => {
    expect(signature("secret", "123", "{}")).toHaveLength(64);
    expect(signature("secret", "123", "{}")).not.toEqual(
      signature("secret", "124", "{}"),
    );
  });
});
describe("Coupon rendering", () => {
  it.each(["landscape", "portrait"] as const)(
    "renders a valid %s PNG with escaped input",
    async (layout) => {
      const b = await couponImage({
        number: "TEST-123",
        name: "<script>&test",
        campaign: "Test & Win",
        url: "https://example.com/verify/123",
        template: { ...defaultTemplate, layout },
      });
      const m = await sharp(b).metadata();
      expect(m.format).toBe("png");
      expect(m.width).toBe(layout === "portrait" ? 720 : 1428);
      expect(m.height).toBeGreaterThan(500);
    },
  );
});

describe("QR usability", () => {
  it.each(["landscape", "portrait"] as const)(
    "decodes the QR from a generated %s coupon",
    async (layout) => {
      const url = "https://draw.example.com/verify/" + "a".repeat(48);
      const b = await couponImage({
        number: "TEST-123",
        name: "Sample",
        campaign: "Test",
        url,
        template: { ...defaultTemplate, layout, background: "#ffffff" },
      });
      const { data, info } = await sharp(b)
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      expect(
        jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data,
      ).toBe(url);
    },
  );
  it("chooses a readable text color", () => {
    expect(couponForeground("#ffffff")).toBe("#000000");
    expect(couponForeground("#122448")).toBe("#ffffff");
  });
});
