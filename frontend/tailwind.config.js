/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        coral: {
          DEFAULT: "#E65747",
          hover: "#d14839",
          soft: "#FCEBE9",
        },
        amberbrand: {
          DEFAULT: "#F5C46B",
          soft: "#FDF3DE",
        },
        butter: {
          DEFAULT: "#FAEB95",
          soft: "#FDF7CF",
        },
        mint: {
          DEFAULT: "#90DCCA",
          soft: "#E2F7F2",
          dark: "#1B6B5B",
        },
        cream: "#FFFDF7",
        charcoal: {
          DEFAULT: "#1E1E1E",
          soft: "#4A4A4A",
          muted: "#767676",
        },
      },
      fontFamily: {
        sans: ["'Plus Jakarta Sans'", "Inter", "system-ui", "-apple-system", "sans-serif"],
      },
      boxShadow: {
        card: "0 4px 20px -4px rgba(30, 30, 30, 0.08)",
        "card-hover": "0 12px 28px -6px rgba(230, 87, 71, 0.16)",
      },
    },
  },
  plugins: [],
};
