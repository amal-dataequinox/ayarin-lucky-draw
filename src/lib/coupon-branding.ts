import type { Template } from "./types";
/** Branding is campaign-wide; issuance data and the remaining design stay snapshotted. */
export function couponBranding(
  snapshot: Template,
  current?: Template,
): Template {
  if (!current) return snapshot;
  return {
    ...snapshot,
    brand: current.brand,
    showBrand: current.showBrand,
    showAppIcon: current.showAppIcon,
    logoId: current.logoId,
    logoPosition: current.logoPosition,
  };
}
