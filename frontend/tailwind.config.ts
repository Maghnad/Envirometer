/** @type {import('tailwindcss').Config} */
const config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-jakarta)", "system-ui", "sans-serif"],
        serif: ["var(--font-newsreader)", "Georgia", "serif"],
        mono: ["var(--font-plex-mono)", "monospace"],
      },
      colors: {
        canvas: "#F4F1EA",
        surface: "#FCFBF8",
        well: "#EAE5DA",
        ink: "#161616",
        muted: "#52525B",
        hairline: "#D6D1C4",
        pine: "#134E3A",
      },
    },
  },
  plugins: [],
};

export default config;
