import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Deep navy
        navy: {
          50: "#f0f4f8",
          100: "#d9e2ec",
          200: "#bcccdc",
          300: "#9fb3c8",
          400: "#829ab1",
          500: "#627d98",
          600: "#486581",
          700: "#334e68",
          800: "#1e3a5f",
          900: "#0b1f3a",
          950: "#061021",
        },
        // Teal
        teal: {
          50: "#f0fdfa",
          100: "#ccfbf1",
          200: "#99f6e4",
          300: "#5eead4",
          400: "#2dd4bf",
          500: "#14b8a6",
          600: "#0d9488",
          700: "#0f766e",
          800: "#115e59",
          900: "#134e4a",
          950: "#042f2e",
        },
        // Soft cyan
        cyan: {
          50: "#ecfeff",
          100: "#cffafe",
          200: "#a5f3fc",
          300: "#67e8f9",
          400: "#22d3ee",
          500: "#06b6d4",
          600: "#0891b2",
          700: "#0e7490",
          800: "#155e75",
          900: "#164e63",
        },
        // Light green / mint
        mint: {
          50: "#f2fbf7",
          100: "#e1f7ec",
          200: "#c3eed8",
          300: "#96e0be",
          400: "#62cc9e",
          500: "#3bb182",
          600: "#2b9068",
          700: "#247355",
          800: "#1f5c45",
          900: "#1b4c3a",
        },
        // Subtle lavender
        lavender: {
          50: "#f6f5fb",
          100: "#ede9f8",
          200: "#ddd5f2",
          300: "#c4b6e8",
          400: "#a68fdb",
          500: "#8c6bcc",
          600: "#7551b8",
          700: "#613f9c",
          800: "#50367f",
          900: "#432f67",
        },
      },
      boxShadow: {
        soft: "0 2px 15px -3px rgba(11, 31, 58, 0.05), 0 4px 6px -4px rgba(11, 31, 58, 0.03)",
        card: "0 10px 30px -5px rgba(11, 31, 58, 0.08)",
        glow: "0 0 25px -5px rgba(20, 184, 166, 0.25)",
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
