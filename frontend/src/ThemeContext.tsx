import { createContext, useContext, createSignal, createEffect, ParentComponent } from "solid-js";
import { themes, type Theme } from "./themes";

interface ThemeContextValue {
  theme: () => Theme;
  setTheme: (id: string) => void;
  themes: Theme[];
}

const ThemeContext = createContext<ThemeContextValue>();

function applyTheme(theme: Theme) {
  const root = document.documentElement;
  const c = theme.colors;
  root.style.setProperty("--color-black", c.black);
  root.style.setProperty("--color-deep", c.deep);
  root.style.setProperty("--color-dark", c.dark);
  root.style.setProperty("--color-primary", c.primary);
  root.style.setProperty("--color-accent", c.accent);
  root.style.setProperty("--color-glow", c.glow);
  root.style.setProperty("--color-secondary", c.secondary);
  root.style.setProperty("--color-text", c.text);
  root.style.setProperty("--color-muted", c.muted);
  root.style.setProperty("--color-highlight", c.highlight);
  root.style.setProperty("--gradient-bg", theme.gradientBg);
}

export const ThemeProvider: ParentComponent = (props) => {
  const savedId = localStorage.getItem("voidcast-theme") || "void-purple";
  const initial = themes.find((t) => t.id === savedId) || themes[0];
  const [theme, setThemeSignal] = createSignal<Theme>(initial);

  const setTheme = (id: string) => {
    const found = themes.find((t) => t.id === id);
    if (found) {
      setThemeSignal(found);
      localStorage.setItem("voidcast-theme", id);
    }
  };

  createEffect(() => {
    applyTheme(theme());
  });

  return (
    <ThemeContext.Provider value={{ theme, setTheme, themes }}>
      {props.children}
    </ThemeContext.Provider>
  );
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
