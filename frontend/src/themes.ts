export interface Theme {
  id: string;
  name: string;
  colors: {
    black: string;
    deep: string;
    dark: string;
    primary: string;
    accent: string;
    glow: string;
    secondary: string;
    text: string;
    muted: string;
    highlight: string;
  };
  gradientBg: string;
}

export const themes: Theme[] = [
  {
    id: "void-purple",
    name: "Void Purple",
    colors: {
      black: "#05000a",
      deep: "#0a0012",
      dark: "#110020",
      primary: "#2d1b69",
      accent: "#7b2dff",
      glow: "#9945ff",
      secondary: "#ff00aa",
      text: "#e0e0e0",
      muted: "#8580a0",
      highlight: "#00f0ff",
    },
    gradientBg: "linear-gradient(145deg, #05000a 0%, #0a0012 30%, #110020 60%, #0a0012 100%)",
  },
  {
    id: "neon-tokyo",
    name: "Neon Tokyo",
    colors: {
      black: "#0a0a0f",
      deep: "#0d0d1a",
      dark: "#151525",
      primary: "#2a1545",
      accent: "#ff2d95",
      glow: "#ff69b4",
      secondary: "#00e5ff",
      text: "#e8e8f0",
      muted: "#7a7a9a",
      highlight: "#00e5ff",
    },
    gradientBg: "linear-gradient(145deg, #0a0a0f 0%, #1a0a20 30%, #0d0d1a 60%, #0a0a0f 100%)",
  },
  {
    id: "ghost-wire",
    name: "Ghost Wire",
    colors: {
      black: "#020a02",
      deep: "#041208",
      dark: "#0a1f0e",
      primary: "#0d3015",
      accent: "#00ff41",
      glow: "#39ff14",
      secondary: "#ffffff",
      text: "#c0e8c0",
      muted: "#5a8a5a",
      highlight: "#00ff41",
    },
    gradientBg: "linear-gradient(145deg, #020a02 0%, #041208 30%, #0a1f0e 60%, #020a02 100%)",
  },
  {
    id: "blood-circuit",
    name: "Blood Circuit",
    colors: {
      black: "#0a0202",
      deep: "#120404",
      dark: "#1f0a08",
      primary: "#3d1010",
      accent: "#ff2020",
      glow: "#ff4444",
      secondary: "#ff8c00",
      text: "#e0c8c8",
      muted: "#8a5a5a",
      highlight: "#ff8c00",
    },
    gradientBg: "linear-gradient(145deg, #0a0202 0%, #120404 30%, #1f0a08 60%, #0a0202 100%)",
  },
];
