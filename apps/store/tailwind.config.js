/* eslint-disable no-undef */
/* eslint-disable @typescript-eslint/no-require-imports */
/** @type {import('tailwindcss').Config} */

// Dastras tokens (design/tokens.json), light theme. Dark screens read Colors.dark via the theme context.
module.exports = {
  content: ["./app/**/*.{js,jsx,ts,tsx}", "./lib/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        surface: "#F5F7FC",
        raised: "#FFFFFF",
        sunken: "#EAEEF7",
        line: "#DDE3F0",
        ink: "#0E1633",
        muted: "#56607E",
        brand: "#1C3FB7",
        "brand-soft": "#E6ECFC",
        navy: "#0C1A4F",
        saffron: "#FFC400",
        "saffron-soft": "#FFF4CC",
        danger: "#C62A1F",
        "danger-soft": "#FDE6E4",
      },
      fontFamily: {
        sans: ["Onest-Regular"],
        medium: ["Onest-Medium"],
        semibold: ["Onest-SemiBold"],
        bold: ["Onest-Bold"],
        brand: ["Exo2-BlackItalic"],
      },
      borderRadius: { xs: "8px", sm: "12px", md: "16px", lg: "24px", xl: "32px" },
    },
  },
  plugins: [],
};
