import type { Config } from "tailwindcss";

const c = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: c("bg"),
        surface: c("surface"),
        sunken: c("sunken"),
        ink: c("ink"),
        muted: c("muted"),
        faint: c("faint"),
        line: c("line"),
        accent: c("accent"),
        "accent-ink": c("accent-ink"),
        "accent-soft": c("accent-soft"),
        warn: c("warn"),
        "warn-soft": c("warn-soft"),
        danger: c("danger"),
        "danger-soft": c("danger-soft"),
      },
      fontFamily: {
        sans: ["var(--font-geist-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-geist-mono)", "ui-monospace", "monospace"],
        display: ['"Instrument Serif"', "ui-serif", "Georgia", "serif"],
      },
      maxWidth: { page: "72rem" },
    },
  },
  plugins: [],
};

export default config;
