"use client";
import { LedgerProvider } from "./ledger/core";
export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <LedgerProvider defaultPalette="hot-pink" defaultTheme="light">
      {children}
    </LedgerProvider>
  );
}
