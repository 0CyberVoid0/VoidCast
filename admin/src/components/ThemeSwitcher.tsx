import { createSignal, For, Show } from "solid-js";
import { useTheme } from "../lib/ThemeProvider";

export default function ThemeSwitcher() {
  const { theme, setTheme, themes } = useTheme();
  const [open, setOpen] = createSignal(false);

  return (
    <div style={{ position: "relative" }}>
      <button
        onClick={() => setOpen(!open())}
        style={{
          color: "var(--void-gray, #8580a0)",
          background: "none",
          border: "none",
          cursor: "pointer",
          padding: "4px",
          "font-size": "14px",
          transition: "color 0.2s",
        }}
        onMouseEnter={(e) => { e.currentTarget.style.color = "var(--void-violet, #7b2dff)"; }}
        onMouseLeave={(e) => { e.currentTarget.style.color = "var(--void-gray, #8580a0)"; }}
        title="Theme"
      >
        ⚙
      </button>

      <Show when={open()}>
        <div
          style={{
            position: "absolute",
            right: "0",
            top: "100%",
            "margin-top": "8px",
            "z-index": 50,
            width: "256px",
            background: "rgba(15, 0, 30, 0.95)",
            "backdrop-filter": "blur(12px)",
            border: "1px solid rgba(123, 45, 255, 0.3)",
            "border-radius": "8px",
            "box-shadow": "0 4px 30px rgba(123, 45, 255, 0.15)",
            overflow: "hidden",
          }}
        >
          <div style={{ padding: "8px 12px", "border-bottom": "1px solid rgba(123, 45, 255, 0.15)" }}>
            <span style={{ "font-size": "10px", color: "var(--void-violet, #7b2dff)", opacity: 0.6, "letter-spacing": "0.2em", "text-transform": "uppercase" }}>
              ◈ Themes
            </span>
          </div>
          <div style={{ padding: "8px" }}>
            <For each={themes}>
              {(t) => (
                <button
                  onClick={() => { setTheme(t.id); setOpen(false); }}
                  style={{
                    width: "100%",
                    display: "flex",
                    "align-items": "center",
                    gap: "12px",
                    padding: "10px 12px",
                    "border-radius": "6px",
                    border: theme().id === t.id
                      ? `1px solid ${t.colors.violet}66`
                      : "1px solid transparent",
                    background: theme().id === t.id
                      ? `${t.colors.violet}1a`
                      : "transparent",
                    cursor: "pointer",
                    "text-align": "left",
                    transition: "all 0.2s",
                    "font-family": "inherit",
                  }}
                  onMouseEnter={(e) => {
                    if (theme().id !== t.id) {
                      e.currentTarget.style.background = `${t.colors.violet}0d`;
                      e.currentTarget.style.borderColor = `${t.colors.violet}1a`;
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (theme().id !== t.id) {
                      e.currentTarget.style.background = "transparent";
                      e.currentTarget.style.borderColor = "transparent";
                    }
                  }}
                >
                  <div style={{ display: "flex", gap: "4px" }}>
                    <div style={{ width: "12px", height: "12px", "border-radius": "50%", background: t.colors.violet }} />
                    <div style={{ width: "12px", height: "12px", "border-radius": "50%", background: t.colors.glow }} />
                    <div style={{ width: "12px", height: "12px", "border-radius": "50%", background: t.colors.highlight }} />
                  </div>
                  <span style={{
                    "font-size": "10px",
                    "letter-spacing": "0.1em",
                    color: theme().id === t.id ? t.colors.violet : t.colors.gray,
                  }}>
                    {t.label.toUpperCase()}
                  </span>
                  <Show when={theme().id === t.id}>
                    <span style={{
                      "margin-left": "auto",
                      "font-size": "10px",
                      color: t.colors.violet,
                      "text-shadow": `0 0 8px ${t.colors.glow}`,
                    }}>✓</span>
                  </Show>
                </button>
              )}
            </For>
          </div>
        </div>
      </Show>

      <Show when={open()}>
        <div
          style={{ position: "fixed", inset: "0", "z-index": 40 }}
          onClick={() => setOpen(false)}
        />
      </Show>
    </div>
  );
}