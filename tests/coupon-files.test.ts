import { couponReadyEvent } from "../src/lib/coupon-event";
import { mkdirSync, writeFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { inflateSync } from "node:zlib";
import { PDFDocument, PDFDict, PDFRawStream, PDFName } from "pdf-lib";
import sharp from "sharp";
import jsQR from "jsqr";
import { normalizeLogo, readLogoUpload, MAX_LOGO_BYTES } from "../src/lib/logo";
import { couponImage } from "../src/lib/coupon";
import { couponPDF } from "../src/lib/coupon-pdf";
import { defaultTemplate } from "../src/lib/types";
import { templateSchema } from "../src/lib/validation";
const url = "https://draw.example.com/verify/" + "a".repeat(48);
describe("Coupon PDFs and logos", () => {
  it("independently hides brand text and the app icon while preserving old templates", async () => {
    const input = {
      number: "TEST-123",
      name: "Alex",
      campaign: "Brand options",
      url,
      template: defaultTemplate,
    };
    const original = await couponImage(input);
    expect(
      await couponImage({
        ...input,
        template: { ...defaultTemplate, showBrand: true, showAppIcon: true },
      }),
    ).toEqual(original);
    const hidden = await couponImage({
      ...input,
      template: { ...defaultTemplate, showBrand: false },
    });
    expect(hidden).not.toEqual(original);
    expect(
      await couponImage({
        ...input,
        template: {
          ...defaultTemplate,
          brand: "Other brand",
          showBrand: false,
        },
      }),
    ).toEqual(hidden);
    expect(
      await couponImage({
        ...input,
        template: { ...defaultTemplate, showAppIcon: false },
      }),
    ).not.toEqual(original);
    for (const layout of ["landscape", "portrait"] as const) {
      const png = await couponImage({
        ...input,
        template: {
          ...defaultTemplate,
          layout,
          showBrand: false,
          showAppIcon: false,
        },
      });
      const { data, info } = await sharp(png)
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      expect(
        jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data,
      ).toBe(url);
    }
    expect(
      templateSchema.parse({
        ...defaultTemplate,
        showBrand: false,
        showAppIcon: false,
      }),
    ).toMatchObject({ showBrand: false, showAppIcon: false });
  });

  it("hands off PDF and PNG file links in coupon webhooks", () => {
    const event = couponReadyEvent("https://draw.example.com/", "event-1", {
      id: "coupon-1",
      number: "TEST-1",
      token: "a".repeat(48),
      status: "active",
      campaign_id: "campaign-1",
    });
    expect(event.coupon.pdf_url).toBe(
      "https://draw.example.com/api/coupon?token=" + "a".repeat(48),
    );
    expect(event.coupon.mime_type).toBe("application/pdf");
    expect(event.coupon.file_name).toBe("TEST-1.pdf");
    expect(event.coupon.image_url).toContain("format=png");
  });
  it("renders real Latin glyphs rather than identical missing-font boxes", async () => {
    const input = {
      number: "TEST-123",
      name: "Alex",
      campaign: "Campaign",
      url,
      template: defaultTemplate,
    };
    const narrow = await couponImage({
      ...input,
      template: { ...defaultTemplate, title: "IIII" },
    });
    const wide = await couponImage({
      ...input,
      template: { ...defaultTemplate, title: "WWWW" },
    });
    expect(narrow.equals(wide)).toBe(false);
  });
  it("normalizes raster logos and rejects non-raster and oversized uploads", async () => {
    const png = await normalizeLogo(
      await sharp({
        create: {
          width: 1200,
          height: 600,
          channels: 4,
          background: "#ee3355",
        },
      })
        .png()
        .toBuffer(),
    );
    expect(await sharp(png).metadata()).toMatchObject({
      width: 512,
      height: 256,
      format: "png",
    });
    await expect(
      normalizeLogo(
        Buffer.from(
          '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"></svg>',
        ),
      ),
    ).rejects.toThrow("static PNG");
    await expect(
      normalizeLogo(new Uint8Array(MAX_LOGO_BYTES + 1)),
    ).rejects.toThrow("2 MB");
    await expect(
      readLogoUpload(
        new Request("http://localhost", {
          method: "POST",
          body: new Uint8Array(MAX_LOGO_BYTES + 1),
        }),
      ),
    ).rejects.toThrow("2 MB");
    expect(
      templateSchema.safeParse({
        ...defaultTemplate,
        logoId: "https://untrusted/logo.png",
      }).success,
    ).toBe(false);
  });
  for (const layout of ["landscape", "portrait"] as const)
    for (const logoPosition of [
      "top-left",
      "top-center",
      "top-right",
    ] as const) {
      it(`creates a ${layout} PDF with a ${logoPosition} logo and scannable QR`, async () => {
        const logo = await normalizeLogo(
          await sharp({
            create: {
              width: 320,
              height: 120,
              channels: 4,
              background: "#ee3355",
            },
          })
            .png()
            .toBuffer(),
        );
        const png = await couponImage({
          number: "TEST-123",
          name: "Alex",
          campaign: "Logo campaign",
          url,
          logo,
          template: { ...defaultTemplate, layout, logoPosition },
        });
        if (process.env.COUPON_ARTIFACT_DIR) {
          mkdirSync(process.env.COUPON_ARTIFACT_DIR, { recursive: true });
          writeFileSync(
            `${process.env.COUPON_ARTIFACT_DIR}/${layout}-${logoPosition}.png`,
            png,
          );
        }
        const { data, info } = await sharp(png)
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        expect(
          jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data,
        ).toBe(url);
        const x =
          logoPosition === "top-left"
            ? 82
            : logoPosition === "top-center"
              ? info.width / 2
              : info.width - 66;
        const offset = (70 * info.width + x) * 4;
        expect([...data.subarray(offset, offset + 3)]).toEqual([238, 51, 85]);
        const bytes = await couponPDF(png, "TEST-123");
        if (process.env.COUPON_ARTIFACT_DIR) {
          mkdirSync(process.env.COUPON_ARTIFACT_DIR, { recursive: true });
          writeFileSync(
            `${process.env.COUPON_ARTIFACT_DIR}/${layout}-${logoPosition}.pdf`,
            bytes,
          );
        }
        expect(Buffer.from(bytes).subarray(0, 5).toString()).toBe("%PDF-");
        const pdf = await PDFDocument.load(bytes);
        expect(pdf.getPageCount()).toBe(1);
        const resources = pdf.getPage(0).node.Resources()!;
        const xobjects = resources.lookup(PDFName.of("XObject"), PDFDict);
        const embedded = pdf.context.lookup(xobjects.entries()[0][1]);
        if (!(embedded instanceof PDFRawStream))
          throw Error("Missing embedded coupon artwork");
        expect(inflateSync(embedded.contents)).toEqual(
          await sharp(png).removeAlpha().raw().toBuffer(),
        );
        expect(pdf.getPage(0).getSize()).toEqual({
          width: info.width / 2,
          height: info.height / 2,
        });
      });
    }
});
