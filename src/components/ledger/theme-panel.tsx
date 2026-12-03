import { TextInput } from "./forms";
import { DialogTrigger } from "react-aria-components";
import { useState } from "react";
import { Palette } from "lucide-react";
import { Button, Drawer, IconButton, useTheme } from "./core";
import { colorPresets, type ColorPreset } from "./palettes";
export function ThemePanel({ compact = false }: { compact?: boolean }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const { palette, setPalette, theme, setTheme } = useTheme();
  return (
    <DialogTrigger isOpen={open} onOpenChange={setOpen}>
      {compact ? (
        <IconButton
          label="Customize colors"
          variant="ghost"
          onPress={() => setOpen(true)}
        >
          <Palette size={18} />
        </IconButton>
      ) : (
        <Button onPress={() => setOpen(true)}>
          <Palette size={16} />
          Customize colors
        </Button>
      )}
      <Drawer title="Theme studio" isOpen={open} onOpenChange={setOpen}>
        <div className="ld-theme-studio">
          <p className="ld-hint">
            Preview changes across the workspace. Preferences save automatically
            on this device.
          </p>
          <fieldset className="ld-theme-appearance">
            <legend>Appearance</legend>
            {(["light", "dark", "system"] as const).map((t) => (
              <label key={t}>
                <input
                  type="radio"
                  name="studio-appearance"
                  checked={theme === t}
                  onChange={() => setTheme(t)}
                />
                <span>{t[0].toUpperCase() + t.slice(1)}</span>
              </label>
            ))}
          </fieldset>
          <div className="ld-theme-summary">
            <strong>Neutral surfaces. Your accent.</strong>
            <p>
              White and soft gray in light mode. Charcoal in dark mode. Color is
              reserved for actions, selection, and data.
            </p>
          </div>
          <TextInput
            label="Find a color theme"
            placeholder="Try pink, blue, or lime…"
            value={query}
            onChange={setQuery}
          />
          <fieldset className="ld-theme-presets">
            <legend>Color palette · {colorPresets.length} options</legend>
            {colorPresets
              .filter((p) =>
                (p.name + " " + p.description)
                  .toLowerCase()
                  .includes(query.toLowerCase()),
              )
              .map((p) => (
                <label
                  key={p.id}
                  className="ld-theme-option"
                  data-selected={palette === p.id || undefined}
                >
                  <input
                    type="radio"
                    name="color-palette"
                    value={p.id}
                    checked={palette === p.id}
                    onChange={() => setPalette(p.id as ColorPreset)}
                  />
                  <span>
                    <strong>{p.name}</strong>
                    <small>{p.description}</small>
                    <span className="ld-theme-swatches" aria-hidden="true">
                      {[
                        p.light.primary,
                        p.light.selected,
                        p.light.canvas,
                        p.dark.canvas,
                        p.dark.primary,
                      ].map((c, i) => (
                        <i key={i} style={{ background: c }} />
                      ))}
                    </span>
                  </span>
                </label>
              ))}
          </fieldset>
          {!colorPresets.some((p) =>
            (p.name + " " + p.description)
              .toLowerCase()
              .includes(query.toLowerCase()),
          ) && (
            <p role="status" className="ld-hint">
              No matching themes. Try another color.
            </p>
          )}
          <div className="ld-theme-panel-footer">
            <Button size="sm" onPress={() => setPalette("blue")}>
              Reset to blue
            </Button>
            <Button size="sm" variant="primary" onPress={() => setOpen(false)}>
              Done
            </Button>
          </div>
        </div>
      </Drawer>
    </DialogTrigger>
  );
}
