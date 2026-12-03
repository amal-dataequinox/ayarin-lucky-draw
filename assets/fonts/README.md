# Coupon fonts

DejaVu Sans regular/bold and DejaVu Sans Mono regular/bold, from `dejavu-fonts-ttf@2.37.3` (DejaVu 2.37). Redistributed unmodified under the included LICENSE-DejaVu.txt. Source: https://dejavu-fonts.github.io/

`fonts.conf` points at this directory so server rendering works without system fonts. `src/lib/coupon-fonts.ts` sets the configuration, Docker sets it at startup, and Next output tracing bundles these assets for serverless deployment.

Inter Latin regular/semibold/bold WOFF files from `@fontsource/inter@5.3.0`, redistributed unmodified under LICENSE-Inter.txt (SIL Open Font License). These preserve the original Ledger coupon typography. Satori embeds font outlines into the shared artwork; DejaVu provides the bold monospace coupon number and extended character fallback.
