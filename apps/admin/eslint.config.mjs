import tsParser from "@typescript-eslint/parser";

// Only no-console for now (audit A21); add real rules here as the app is cleaned up.
export default [
  { linterOptions: { noInlineConfig: true } },
  { ignores: ["node_modules/**", "dist/**", ".expo/**", ".export-check/**"] },
  {
    files: ["**/*.{js,jsx,ts,tsx}"],
    languageOptions: {
      parser: tsParser,
      parserOptions: { sourceType: "module", ecmaFeatures: { jsx: true } },
    },
    rules: { "no-console": "error" },
  },
];
