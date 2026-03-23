/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        "void-black": "var(--color-black)",
        "void-deep": "var(--color-deep)",
        "void-dark": "var(--color-dark)",
        "void-purple": "var(--color-primary)",
        "void-violet": "var(--color-accent)",
        "void-magenta": "var(--color-secondary)",
        "void-cyan": "var(--color-highlight)",
        "void-nebula": "#1a0030",
        "void-gray": "var(--color-muted)",
        "void-dim": "#1a1a2e",
        "void-glow": "var(--color-glow)",
      },
      fontFamily: {
        mono: ['"Share Tech Mono"', "monospace"],
        display: ['"Orbitron"', "sans-serif"],
      },
      animation: {
        glitch: "glitch 2s infinite",
        "pulse-purple": "pulse-purple 2s ease-in-out infinite",
        "void-pulse": "void-pulse 3s ease-in-out infinite",
        scanline: "scanline 8s linear infinite",
        waveform: "waveform 1.2s ease-in-out infinite",
        "nebula-drift": "nebula-drift 20s ease-in-out infinite",
        "portal-spin": "portal-spin 12s linear infinite",
        flicker: "flicker 4s linear infinite",
        "transmission-fade": "transmission-fade 0.5s ease-out forwards",
      },
      keyframes: {
        glitch: {
          "0%, 100%": { transform: "translate(0)" },
          "20%": { transform: "translate(-2px, 2px)" },
          "40%": { transform: "translate(-2px, -2px)" },
          "60%": { transform: "translate(2px, 2px)" },
          "80%": { transform: "translate(2px, -2px)" },
        },
        "pulse-purple": {
          "0%, 100%": { opacity: "1", boxShadow: "0 0 5px var(--color-accent)" },
          "50%": { opacity: "0.7", boxShadow: "0 0 20px var(--color-accent), 0 0 40px var(--color-glow)" },
        },
        "void-pulse": {
          "0%, 100%": { opacity: "0.6", transform: "scale(1)" },
          "50%": { opacity: "1", transform: "scale(1.02)" },
        },
        scanline: {
          "0%": { transform: "translateY(-100%)" },
          "100%": { transform: "translateY(100%)" },
        },
        waveform: {
          "0%, 100%": { height: "20%" },
          "50%": { height: "80%" },
        },
        "nebula-drift": {
          "0%, 100%": { transform: "translate(0, 0) scale(1)", opacity: "0.3" },
          "33%": { transform: "translate(30px, -20px) scale(1.1)", opacity: "0.5" },
          "66%": { transform: "translate(-20px, 15px) scale(0.95)", opacity: "0.35" },
        },
        "portal-spin": {
          "0%": { transform: "rotate(0deg)" },
          "100%": { transform: "rotate(360deg)" },
        },
        flicker: {
          "0%, 100%": { opacity: "1" },
          "92%": { opacity: "1" },
          "93%": { opacity: "0.3" },
          "94%": { opacity: "1" },
          "96%": { opacity: "0.5" },
          "97%": { opacity: "1" },
        },
        "transmission-fade": {
          "0%": { opacity: "0", transform: "translateY(4px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
    },
  },
  plugins: [],
};
