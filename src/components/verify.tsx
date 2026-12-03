"use client";
import { useEffect, useState } from "react";
import { ShieldCheck, ShieldX, ScanLine } from "lucide-react";
import { Brand, Status, date } from "./ui";
import { ThemePanel } from "./ledger/theme-panel";
import { configured } from "@/lib/backend";
import { readDemo } from "@/lib/demo";
type Verification = {
  number: string;
  status: string;
  created_at: string;
  campaigns: { name: string; status: string; ends_at: string };
};
export default function Verify({ token }: { token: string }) {
  const [data, setData] = useState<Verification | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    async function load() {
      try {
        if (!configured) {
          const w = readDemo(),
            cp = w.coupons.find((c) => c.token === token),
            c = w.campaigns.find((c) => c.id === cp?.campaign_id);
          if (!cp || !c)
            throw Error("This coupon was not found in this demo browser");
          setData({
            number: cp.number,
            status: cp.status,
            created_at: cp.created_at,
            campaigns: { name: c.name, status: c.status, ends_at: c.ends_at },
          });
        } else {
          const res = await fetch(
            "/api/verify?token=" + encodeURIComponent(token),
          );
          const d = await res.json();
          if (!res.ok) throw Error(d.error);
          setData(d);
        }
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [token]);
  const valid =
    data?.status === "active" && data.campaigns.status !== "cancelled";
  return (
    <div className="public-page">
      <header className="public-header">
        <Brand />
        <ThemePanel compact />
      </header>
      <section className="panel verify-card">
        <div
          className="verify-icon"
          style={
            !valid
              ? { background: "var(--ld-subtle)", color: "var(--ld-muted)" }
              : {}
          }
        >
          {loading ? (
            <ScanLine size={32} />
          ) : valid ? (
            <ShieldCheck size={36} />
          ) : (
            <ShieldX size={36} />
          )}
        </div>
        <h1>
          {loading
            ? "Checking coupon…"
            : error
              ? "Coupon not found"
              : valid
                ? "Verified coupon"
                : "Coupon not eligible"}
        </h1>
        {error ? (
          <p className="error">{error}</p>
        ) : (
          data && (
            <>
              <p className="muted">
                {valid
                  ? "This coupon is recognized by the campaign system."
                  : "This coupon has been revoked or its campaign cancelled."}
              </p>
              <div className="detail-list">
                <div>
                  <span>Coupon number</span>
                  <strong
                    style={{
                      fontFamily: "monospace",
                      overflowWrap: "anywhere",
                    }}
                  >
                    {data.number}
                  </strong>
                </div>
                <div>
                  <span>Campaign</span>
                  <strong>{data.campaigns.name}</strong>
                </div>
                <div>
                  <span>Coupon status</span>
                  <Status value={data.status} />
                </div>
                <div>
                  <span>Campaign status</span>
                  <Status value={data.campaigns.status} />
                </div>
                <div>
                  <span>Issued</span>
                  <strong>{date(data.created_at)}</strong>
                </div>
              </div>
              {configured && (
                <div className="row">
                  <a
                    className="ld-button ld-button--primary ld-button--md"
                    href={"/api/coupon?token=" + token}
                    download
                  >
                    Download PDF
                  </a>
                  <a
                    className="ld-button ld-button--secondary ld-button--md"
                    href={"/api/coupon?format=png&token=" + token}
                    download
                  >
                    Download image (PNG)
                  </a>
                </div>
              )}
              <div className="hint-box">
                Verification confirms the coupon record, not ownership or a
                winning result. Scanning does not redeem the coupon.
              </div>
            </>
          )
        )}
        {!configured && (
          <p className="muted" style={{ marginTop: 20 }}>
            Demo verification · This browser only
          </p>
        )}
      </section>
    </div>
  );
}
