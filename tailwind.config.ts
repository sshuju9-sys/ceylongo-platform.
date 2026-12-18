import type { Config } from "tailwindcss";

// Tokens mirror src/styles/ceylongo.css so utilities and custom CSS stay in sync.
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        midnight: { DEFAULT: "#0B1B33", 700: "#13294B", 500: "#1E3A66" },
        teal: { DEFAULT: "#14C8BA", deep: "#0E8F86" },
        ivory: { DEFAULT: "#FBF7EE", 200: "#F3EDDF" },
        coral: { DEFAULT: "#FF6B57", deep: "#E4503C" },
      },
      fontFamily: {
        display: ["var(--font-display)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
