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
  root.style.setProperty("--void-black", c.black);
  root.style.setProperty("--void-deep", c.deep);
  root.style.setProperty("--void-dark", c.dark);
  root.style.setProperty("--void-accent", c.purple);
  root.style.setProperty("--void-violet", c.violet);
  root.style.setProperty("--void-glow", c.glow);
  root.style.setProperty("--void-gray", c.gray);
  root.style.setProperty("--void-cyan", c.cyan);
  root.style.setProperty("--void-highlight", c.highlight);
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
