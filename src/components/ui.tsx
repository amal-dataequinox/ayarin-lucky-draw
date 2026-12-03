"use client";
import { configured } from "@/lib/backend";
import { couponForeground } from "@/lib/color";
import { Badge } from "./ledger/core";
import { Ticket } from "lucide-react";
import type { Template } from "@/lib/types";
import { useEffect, useState, type ReactNode } from "react";
import QRCode from "qrcode";
export function Status({ value }: { value: string }) {
  return (
    <Badge
      tone={
        ["live", "active", "delivered", "fulfilled", "completed"].includes(
          value,
        )
          ? "success"
          : ["paused", "pending", "processing", "claimed"].includes(value)
            ? "warning"
            : ["revoked", "failed", "cancelled", "rejected"].includes(value)
              ? "danger"
              : "neutral"
      }
    >
      {value.replaceAll("_", " ")}
    </Badge>
  );
}
export function Brand() {
  return (
    <div className="brand">
      <span className="brand-icon">
        <Ticket size={23} />
      </span>
      <div>
        <strong>
          ayarin<span> draw</span>
        </strong>
        <small>CAMPAIGN WORKSPACE</small>
      </div>
    </div>
  );
}
export function QR({ value, size = 112 }: { value: string; size?: number }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 2,
      errorCorrectionLevel: "H",
    }).then((v) => {
      if (alive) setSrc(v);
    });
    return () => {
      alive = false;
    };
  }, [value, size]);
  return src ? (
    <img
      src={src}
      width={size}
      height={size}
      alt="Coupon verification QR code"
    />
  ) : (
    <span
      style={{
        width: size,
        height: size,
        background: "white",
        display: "block",
      }}
    />
  );
}
type CouponPreviewProps = {
  template: Template;
  number?: string;
  name?: string;
  campaign?: string;
  url?: string;
  token?: string;
  sample?: boolean;
};
export function CouponPreview(props: CouponPreviewProps) {
  return configured ? (
    <RenderedCouponPreview {...props} />
  ) : (
    <DemoCouponPreview {...props} />
  );
}
function RenderedCouponPreview({
  template,
  number = "FEST-8A31-4B92",
  name = "Alex Morgan",
  campaign = "The festive lucky draw",
  token,
  sample = false,
}: CouponPreviewProps) {
  const body = JSON.stringify({ template, number, name, campaign });
  const requestKey = sample ? "sample" : token || body;
  const [result, setResult] = useState<{
    key: string;
    src?: string;
    error?: string;
  }>({ key: "" });
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let objectURL: string | undefined;
    setResult({ key: requestKey });
    const timer = setTimeout(
      async () => {
        try {
          const response = await fetch(
            sample
              ? "/api/coupon-preview?sample=1"
              : token
                ? "/api/coupon-preview?token=" + encodeURIComponent(token)
                : "/api/coupon-preview",
            {
              method: token || sample ? "GET" : "POST",
              ...(token || sample
                ? {}
                : { headers: { "Content-Type": "application/json" }, body }),
              signal: controller.signal,
            },
          );
          if (!response.ok) {
            const data = await response.json();
            throw Error(data.error || "Preview unavailable");
          }
          const blob = await response.blob();
          if (controller.signal.aborted) return;
          objectURL = URL.createObjectURL(blob);
          setResult({ key: requestKey, src: objectURL });
        } catch (e) {
          if (!controller.signal.aborted)
            setResult({
              key: requestKey,
              error: e instanceof Error ? e.message : "Preview unavailable",
            });
        }
      },
      token ? 0 : 300,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
      if (objectURL) URL.revokeObjectURL(objectURL);
    };
  }, [requestKey, body, token, sample, retry]);
  const current = result.key === requestKey ? result : undefined;
  return (
    <div
      className={`coupon-artwork ${template.layout}`}
      aria-busy={!current?.src && !current?.error}
    >
      {current?.src ? (
        <img
          src={current.src}
          alt={`Coupon ${number}: ${campaign}${template.showName ? `, ${name}` : ""}. Download the PDF for the same artwork and verification QR.`}
        />
      ) : current?.error ? (
        <div className="coupon-artwork-message" role="alert">
          <p>{current.error}</p>
          <button className="ld-button" onClick={() => setRetry((v) => v + 1)}>
            Retry preview
          </button>
        </div>
      ) : (
        <div className="coupon-artwork-message" role="status">
          Rendering coupon preview…
        </div>
      )}
    </div>
  );
}
function DemoCouponPreview({
  template: t,
  number = "FEST-8A31-4B92",
  name = "Alex Morgan",
  campaign = "The festive lucky draw",
  url = "https://example.com/preview",
}: {
  template: Template;
  number?: string;
  name?: string;
  campaign?: string;
  url?: string;
}) {
  const [logoSrc, setLogoSrc] = useState("");
  useEffect(() => {
    setLogoSrc(
      t.logoId
        ? !configured
          ? localStorage.getItem("ayarin-demo-logo:" + t.logoId) || ""
          : "/api/brand-logo?id=" + encodeURIComponent(t.logoId)
        : "",
    );
  }, [t.logoId]);
  return (
    <div
      className={`coupon-preview ${t.layout}`}
      style={{
        background: t.background,
        color: couponForeground(t.background),
        borderLeftColor: t.accent,
      }}
    >
      {logoSrc && (
        <div className={`coupon-logo ${t.logoPosition || "top-left"}`}>
          <img src={logoSrc} alt={`${t.brand} logo`} />
        </div>
      )}
      <div className="coupon-brand">
        {t.showAppIcon !== false && <Ticket size={20} />}
        {t.showBrand !== false && t.brand}
        <span>LUCKY DRAW ENTRY</span>
      </div>
      <div className="coupon-inner">
        <div>
          <h2>{t.title}</h2>
          <p>{campaign}</p>
          <small>{t.subtitle}</small>
          <strong className="coupon-number">{number}</strong>
          {t.showName && <span>{name}</span>}
        </div>
        <div className="coupon-qr">
          <QR value={url} />
          <small>SCAN TO VERIFY</small>
        </div>
      </div>
      <footer>{t.footer}</footer>
    </div>
  );
}
export function date(value: string, zone = "Asia/Kolkata") {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: zone,
  }).format(new Date(value));
}
export function download(filename: string, content: string, type = "text/csv") {
  const u = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = u;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
}

export function TableRegion({
  label,
  compact = false,
  children,
}: {
  label: string;
  compact?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="listing-frame">
      {!compact && (
        <div className="table-scroll-hint">
          Scroll horizontally to view all columns →
        </div>
      )}
      <div
        data-listing={label}
        className={`table-scroll${compact ? " table-scroll--compact" : ""}`}
        role="region"
        aria-label={`${label} table, scroll horizontally for more columns`}
        tabIndex={0}
      >
        {children}
      </div>
    </div>
  );
}
