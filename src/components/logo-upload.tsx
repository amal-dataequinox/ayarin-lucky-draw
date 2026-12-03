"use client";
import { useState, useId } from "react";
import { configured } from "@/lib/backend";
import { Button } from "./ledger/core";
export function LogoUpload({
  orgId,
  hasLogo,
  onLogo,
  onBusy,
}: {
  orgId: string;
  hasLogo: boolean;
  onLogo: (id?: string) => void;
  onBusy: (busy: boolean) => void;
}) {
  const helpId = useId();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <div className="logo-upload stack">
      <label className="field">
        <span>Brand logo</span>
        <input
          type="file"
          aria-label="Brand logo"
          aria-describedby={helpId}
          accept="image/png,image/jpeg,image/webp"
          disabled={busy}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            setError("");
            setBusy(true);
            onBusy(true);
            try {
              if (
                !["image/png", "image/jpeg", "image/webp"].includes(file.type)
              )
                throw Error("Use a PNG, JPEG or WebP logo");
              if (file.size > 2 * 1024 * 1024)
                throw Error("Choose a logo smaller than 2 MB");
              let id: string;
              if (configured) {
                const r = await fetch(
                  "/api/brand-logo?org=" + encodeURIComponent(orgId),
                  {
                    method: "POST",
                    headers: { "Content-Type": file.type },
                    body: file,
                  },
                );
                const result = await r.json();
                if (!r.ok) throw Error(result.error || "Logo upload failed");
                id = result.id;
              } else {
                const bitmap = await createImageBitmap(file);
                try {
                  if (bitmap.width * bitmap.height > 16000000)
                    throw Error("Logo dimensions are too large");
                  const ratio = Math.min(
                      1,
                      512 / bitmap.width,
                      256 / bitmap.height,
                    ),
                    canvas = document.createElement("canvas");
                  canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
                  canvas.height = Math.max(
                    1,
                    Math.round(bitmap.height * ratio),
                  );
                  const context = canvas.getContext("2d");
                  if (!context) throw Error("Image preview unavailable");
                  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
                  id = crypto.randomUUID();
                  localStorage.setItem(
                    "ayarin-demo-logo:" + id,
                    canvas.toDataURL("image/png"),
                  );
                } finally {
                  bitmap.close();
                }
              }
              onLogo(id);
            } catch (e) {
              setError(e instanceof Error ? e.message : "Logo upload failed");
            } finally {
              setBusy(false);
              onBusy(false);
            }
          }}
        />
        <small id={helpId}>
          PNG, JPEG or WebP · up to 2 MB. Transparent PNG works best. Uploaded
          artwork is publicly accessible through its image link.
        </small>
      </label>
      {busy && (
        <p role="status" className="muted">
          Preparing your logo…
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {hasLogo && (
        <Button
          size="sm"
          isDisabled={busy}
          onPress={() => {
            setError("");
            onLogo(undefined);
          }}
        >
          Remove logo from design
        </Button>
      )}
    </div>
  );
}
