/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      keyframes: { splash: { from: { transform: "scaleX(0)" }, to: { transform: "scaleX(1)" } } },
      colors: { navy: "#0b1f4b", volt: "#f5c400", gold: "#b8860b", ok: "#16a34a" },
    },
  },
  plugins: [],
};
