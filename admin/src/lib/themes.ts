export interface Theme {
  id: string;
  name: string;
  colors: {
    black: string;
    deep: string;
    dark: string;
    purple: string;
    violet: string;
    glow: string;
    gray: string;
    cyan: string;
    highlight: string;
  };
  label: string;
}

export const themes: Theme[] = [
  {
    id: "void-purple",
    name: "Void Purple",
    label: "Void Purple",
    colors: {
      black: "#05000a",
      deep: "#0a0012",
      dark: "#110020",
      purple: "#2d1b69",
      violet: "#7b2dff",
      glow: "#9945ff",
      gray: "#8580a0",
      cyan: "#00ffd5",
      highlight: "#ff00aa",
    },
  },
  {
    id: "neon-toxin",
    name: "Neon Toxin",
    label: "Neon Toxin",
    colors: {
      black: "#000a04",
      deep: "#001208",
      dark: "#002010",
      purple: "#0a4d2e",
      violet: "#00ff88",
      glow: "#39ff8e",
      gray: "#80a090",
      cyan: "#00ffd5",
      highlight: "#ffcc00",
    },
  },
  {
    id: "blood-circuit",
    name: "Blood Circuit",
    label: "Blood Circuit",
    colors: {
      black: "#0a0000",
      deep: "#120004",
      dark: "#200008",
      purple: "#691b2d",
      violet: "#ff2d5b",
      glow: "#ff4570",
      gray: "#a08085",
      cyan: "#ff8844",
      highlight: "#ffaa00",
    },
  },
  {
    id: "ghost-wire",
    name: "Ghost Wire",
    label: "Ghost Wire",
    colors: {
      black: "#050508",
      deep: "#0a0a10",
      dark: "#101018",
      purple: "#2a2a45",
      violet: "#8888cc",
      glow: "#aaaaee",
      gray: "#808090",
      cyan: "#ccccff",
      highlight: "#ffffff",
    },
  },
];
