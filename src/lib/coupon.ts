import "./coupon-fonts";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement as el, type CSSProperties, type ReactNode } from "react";
import satori from "satori";
import { couponForeground } from "./color";
import QRCode from "qrcode";
import sharp from "sharp";
import type { Template } from "./types";

const font = (file: string) =>
  readFileSync(join(process.cwd(), "assets/fonts", file));
const fonts = [
  {
    name: "Inter",
    data: font("inter-latin-400-normal.woff"),
    weight: 400 as const,
  },
  {
    name: "Inter",
    data: font("inter-latin-600-normal.woff"),
    weight: 600 as const,
  },
  {
    name: "Inter",
    data: font("inter-latin-700-normal.woff"),
    weight: 700 as const,
  },
  {
    name: "Coupon Mono",
    data: font("DejaVuSansMono-Bold.ttf"),
    weight: 700 as const,
  },
  { name: "Fallback", data: font("DejaVuSans.ttf"), weight: 400 as const },
];
const box = (style: CSSProperties, ...children: ReactNode[]) =>
  el(
    "div",
    { style: { display: "flex", boxSizing: "border-box", ...style } },
    ...children,
  );

/** The original coupon card's layout, rendered once for all three delivery surfaces.
 * Natural height preserves spacing for wrapped copy and logos; exports never stretch it.
 * Fonts become SVG paths so Docker/serverless font availability cannot change the result.
 */
export async function couponImage(input: {
  number: string;
  name: string;
  campaign: string;
  url: string;
  template: Template;
  logo?: Uint8Array;
}) {
  const t = input.template;
  const portrait = t.layout === "portrait";
  const width = portrait ? 360 : 714;
  const fg = couponForeground(t.background);
  const qr = await QRCode.toDataURL(input.url, {
    width: 336,
    margin: 2,
    errorCorrectionLevel: "H",
  });
  const logo = input.logo
    ? await sharp(input.logo)
        .resize({
          width: 360,
          height: 160,
          fit: "inside",
          withoutEnlargement: true,
        })
        .png()
        .toBuffer({ resolveWithObject: true })
    : null;
  const ticket = el(
    "svg",
    {
      width: 20,
      height: 20,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: fg,
      strokeWidth: 2,
      strokeLinecap: "round",
      strokeLinejoin: "round",
    },
    el("path", {
      d: "M2 9a3 3 0 0 1 0 6v3a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-3a3 3 0 0 1 0-6V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z",
    }),
    el("path", { d: "M13 5v2m0 4v2m0 4v2" }),
  );
  const tree = box(
    {
      width,
      backgroundColor: t.background,
      color: fg,
      fontFamily: "Inter, Fallback",
      borderRadius: 15,
      borderLeft: `8px solid ${t.accent}`,
      padding: 28,
      flexDirection: "column",
      overflow: "hidden",
    },
    logo &&
      box(
        {
          marginBottom: 16,
          justifyContent:
            t.logoPosition === "top-right"
              ? "flex-end"
              : t.logoPosition === "top-center"
                ? "center"
                : "flex-start",
        },
        el("img", {
          src: `data:image/png;base64,${logo.data.toString("base64")}`,
          width: logo.info.width / 2,
          height: logo.info.height / 2,
        }),
      ),
    box(
      {
        alignItems: "center",
        gap: 8,
        fontSize: 13,
        fontWeight: 600,
        letterSpacing: 1,
      },
      t.showAppIcon !== false && ticket,
      t.showBrand !== false &&
        box({ flexShrink: 1, overflowWrap: "anywhere" }, t.brand),
      !portrait &&
        box(
          {
            marginLeft: "auto",
            flexShrink: 0,
            fontSize: 9,
            letterSpacing: 1,
            opacity: 0.65,
          },
          "LUCKY DRAW ENTRY",
        ),
    ),
    box(
      {
        flexDirection: portrait ? "column" : "row",
        gap: 16,
        alignItems: portrait ? "flex-start" : "center",
        justifyContent: "space-between",
        paddingTop: 30,
        paddingBottom: 30,
      },
      box(
        {
          flexDirection: "column",
          flexGrow: 1,
          flexShrink: 1,
          minWidth: 0,
          overflowWrap: "anywhere",
        },
        box(
          {
            fontSize: 25,
            fontWeight: 700,
            lineHeight: 1.2,
            marginBottom: 15,
            letterSpacing: -0.6,
          },
          t.title,
        ),
        box(
          { fontSize: 13, opacity: 0.8, marginBottom: 9, lineHeight: 1.5 },
          input.campaign,
        ),
        box({ fontSize: 12, opacity: 0.65, lineHeight: 1.5 }, t.subtitle),
        box(
          {
            fontFamily: "Coupon Mono",
            fontWeight: 700,
            fontSize: 19,
            letterSpacing: 1,
            marginTop: 20,
            marginBottom: t.showName ? 8 : 0,
            lineHeight: 1.5,
          },
          input.number,
        ),
        t.showName &&
          box({ fontSize: 12, opacity: 0.8, lineHeight: 1.5 }, input.name),
      ),
      box(
        {
          padding: 7,
          backgroundColor: "white",
          borderRadius: 8,
          flexShrink: 0,
          flexDirection: "column",
          alignItems: "center",
        },
        el("img", { src: qr, width: 112, height: 112 }),
        box(
          {
            color: "#111111",
            fontSize: 8,
            letterSpacing: 1,
            marginTop: 4,
            marginBottom: 4,
          },
          "SCAN TO VERIFY",
        ),
      ),
    ),
    box(
      {
        paddingTop: 16,
        borderTop: `1px dashed ${fg}`,
        fontSize: 10,
        lineHeight: 1.5,
        opacity: 0.7,
      },
      t.footer,
    ),
  );
  const svg = await satori(tree, { width, fonts });
  // Rasterize above display resolution, without resizing text or changing the aspect ratio.
  return sharp(Buffer.from(svg), { density: 144 }).png().toBuffer();
}
