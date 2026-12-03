import type { Metadata } from "next";
import Providers from "@/components/providers";
import "@/components/ledger/styles.css";
import "./globals.css";
export const metadata: Metadata = {
  title: "Ayarin · Campaign workspace",
  description:
    "Create campaigns, issue unique coupons, and run auditable lucky draws.",
  robots: { index: false, follow: false },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      data-ledger-palette="hot-pink"
      data-ledger-theme="light"
      suppressHydrationWarning
    >
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
