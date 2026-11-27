/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: { navy: "#0b1f4b", volt: "#f5c400", ok: "#16a34a" },
    },
  },
  plugins: [],
};
