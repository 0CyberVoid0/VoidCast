import { createSignal, For, Show } from "solid-js";
import { useTheme } from "../lib/ThemeProvider";

export default function ThemeSwitcher() {
  const { theme, setTheme, themes } = useTheme();
  const [open, setOpen] = createSignal(false);

  return (
    <div class="relative">
      <button
        onClick={() => setOpen(!open())}
        class="text-void-gray/60 hover:text-void-violet transition-colors p-1 text-sm"
        title="Theme"
      >
        {"\u2699"}
      </button>

      <Show when={open()}>
        <div
          class="absolute right-0 top-full mt-2 z-50 w-64 glass-panel rounded-lg overflow-hidden animate-fade-in"
          style={{ "box-shadow": "0 4px 30px color-mix(in srgb, var(--void-violet) 15%, transparent)" }}
        >
          <div class="px-3 py-2 border-b border-void-violet/15">
            <span class="text-[10px] text-void-violet/60 tracking-[0.2em] uppercase">{"\u25C8"} Themes</span>
          </div>
          <div class="p-2 space-y-1">
            <For each={themes}>
              {(t) => (
                <button
                  onClick={() => { setTheme(t.id); setOpen(false); }}
                  class="w-full flex items-center gap-3 px-3 py-2.5 rounded transition-all duration-200 text-left"
                  classList={{
                    "border border-void-violet/40 bg-void-violet/10": theme().id === t.id,
                    "border border-transparent hover:bg-void-violet/5 hover:border-void-violet/10": theme().id !== t.id,
                  }}
                >
                  <div class="flex gap-1">
                    <div class="w-3 h-3 rounded-full" style={{ background: t.colors.violet }} />
                    <div class="w-3 h-3 rounded-full" style={{ background: t.colors.glow }} />
                    <div class="w-3 h-3 rounded-full" style={{ background: t.colors.highlight }} />
                  </div>
                  <span class="text-[10px] tracking-wider" style={{ color: theme().id === t.id ? t.colors.violet : t.colors.gray }}>
                    {t.label.toUpperCase()}
                  </span>
                  <Show when={theme().id === t.id}>
                    <span class="ml-auto text-[10px]" style={{ color: t.colors.violet, "text-shadow": "0 0 8px " + t.colors.glow }}>{"\u2713"}</span>
                  </Show>
                </button>
              )}
            </For>
          </div>
        </div>
      </Show>

      <Show when={open()}>
        <div class="fixed inset-0 z-40" onClick={() => setOpen(false)} />
      </Show>
    </div>
  );
}
