import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: {
          DEFAULT: "#0B1F44",
          700: "#14294F",
          600: "#1E3A66",
        },
        paper: {
          DEFAULT: "#F8FAFC",
          raised: "#FFFFFF",
          sunken: "#EEF2F7",
        },
        accent: {
          DEFAULT: "#2563EB",
          soft: "#EAF1FF",
          strong: "#1746B8",
        },
        muted: "#596273",
        line: "#DCE3EC",
        positive: "#15803D",
        positiveSoft: "#EAF7EF",
        warning: "#9A5B00",
        warningSoft: "#FDF4E1",
        danger: "#B42318",
        dangerSoft: "#FDECEA",
        info: "#0F6CBD",
        infoSoft: "#EAF3FB",
      },
      fontFamily: {
        sans: [
          "Plus Jakarta Sans",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
        mono: ["ui-monospace", "SFMono-Regular", "Consolas", "monospace"],
      },
      borderRadius: {
        sm: "4px",
        DEFAULT: "6px",
        md: "8px",
        lg: "10px",
      },
      boxShadow: {
        panel: "0 1px 2px rgba(11, 31, 68, 0.06), 0 1px 1px rgba(11, 31, 68, 0.04)",
        lift: "0 10px 30px rgba(11, 31, 68, 0.14)",
      },
      fontSize: {
        "2xs": ["0.6875rem", { lineHeight: "1rem" }],
      },
      maxWidth: {
        content: "1200px",
        prose: "68ch",
      },
      keyframes: {
        "brand-breathe": {
          "0%, 100%": { transform: "scale(0.96)", opacity: "0.82" },
          "50%": { transform: "scale(1.03)", opacity: "1" },
        },
        "brand-orbit": {
          "0%": { transform: "rotate(0deg)" },
          "100%": { transform: "rotate(360deg)" },
        },
        "brand-sweep": {
          "0%": { transform: "translateX(-110%)" },
          "100%": { transform: "translateX(220%)" },
        },
        "offline-pulse": {
          "0%, 100%": { opacity: "0.6" },
          "50%": { opacity: "1" },
        },
      },
      animation: {
        "brand-breathe": "brand-breathe 2.2s ease-in-out infinite",
        "brand-orbit": "brand-orbit 2.8s linear infinite",
        "brand-sweep": "brand-sweep 1.7s ease-in-out infinite",
        "offline-pulse": "offline-pulse 2.4s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
