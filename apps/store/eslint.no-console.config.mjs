import tsParser from "@typescript-eslint/parser";

// Just no-console, so CI can enforce it while the full lint still has older errors.
export default [
  { linterOptions: { noInlineConfig: true } },
  { ignores: ["node_modules/**", "dist/**", ".expo/**", ".export-check/**", "scripts/**"] },
  {
    files: ["**/*.{js,jsx,ts,tsx}"],
    languageOptions: {
      parser: tsParser,
      parserOptions: { sourceType: "module", ecmaFeatures: { jsx: true } },
    },
    rules: { "no-console": "error" },
  },
];
