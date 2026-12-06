import js from "@eslint/js";
import { createTypeScriptImportResolver } from "eslint-import-resolver-typescript";
import importX from "eslint-plugin-import-x";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

const engineFiles = [
  "src/llm/**",
  "src/tailor.ts",
  "src/scorer.ts",
  "src/honesty.ts",
  "src/city.ts",
  "src/loop.ts",
  "src/importResume.ts",
];

export default tseslint.config(
  {
    ignores: [".output/**", ".wxt/**", "coverage/**", "node_modules/**", "test-results/**"],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    settings: { "import-x/resolver-next": [createTypeScriptImportResolver()] },
    plugins: { "import-x": importX },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-assertions": ["error", { assertionStyle: "never" }],
      "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
      "no-console": "error",
      "import-x/no-cycle": "error",
    },
  },
  {
    files: ["entrypoints/**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
    },
  },
  {
    files: ["src/**", "entrypoints/**", "scripts/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "MemberExpression[property.name='sync'][object.property.name='storage']",
          message: "storage.sync is banned: everything stays in storage.local.",
        },
      ],
    },
  },
  {
    files: engineFiles,
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["wxt/*", "**/storage", "**/storage.ts"],
              message: "The engine never touches chrome.* or storage, so it also runs under Node.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["scripts/**"],
    rules: { "no-console": "off" },
  },
  {
    files: ["**/*.js"],
    extends: [tseslint.configs.disableTypeChecked],
  },
);
