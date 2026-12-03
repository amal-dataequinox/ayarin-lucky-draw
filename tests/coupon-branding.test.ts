import { expect, it } from "vitest";
import { couponBranding } from "../src/lib/coupon-branding";
import { defaultTemplate } from "../src/lib/types";
it("applies current branding to old snapshots, including explicit logo removal", () => {
  const old = { ...defaultTemplate, logoId: "old-logo", title: "Issued title" };
  const current = {
    ...defaultTemplate,
    brand: "Updated",
    showBrand: false,
    showAppIcon: false,
    title: "New title",
  };
  const rendered = couponBranding(old, current);
  expect(rendered).toMatchObject({
    brand: "Updated",
    showBrand: false,
    showAppIcon: false,
    title: "Issued title",
  });
  expect(rendered.logoId).toBeUndefined();
  expect(old.logoId).toBe("old-logo");
  expect(
    couponBranding(old, {
      ...current,
      logoId: "new-logo",
      logoPosition: "top-right",
    }),
  ).toMatchObject({ logoId: "new-logo", logoPosition: "top-right" });
});
