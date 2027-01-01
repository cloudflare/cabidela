import cloudflare from "@cloudflare/oxlint-config/vite-plus";
import { defineConfig } from "vite-plus";

export default defineConfig({
  pack: {
    entry: ["src/index.ts"],
    format: ["cjs", "esm"],
    dts: { sourcemap: false },
    sourcemap: false,
    target: "esnext",
    fixedExtension: false,
    // Keep `"use strict"` and `__esModule` in the CommonJS build. Without strict mode, the
    // helper functions would silently ignore writes to a frozen schema instead of throwing.
    outputOptions: { strict: true, esModule: true },
  },
  run: {
    tasks: {
      // `npm run build` runs this. The output comes from the cache when no input changed.
      // `vp pack` does not fail on type errors, so check types first.
      pack: { command: ["vp check --no-fmt --no-lint", "vp pack"] },
    },
  },
  check: {
    fmt: false, // The repo has no formatter.
  },
  lint: {
    extends: [cloudflare],
    env: cloudflare.env,
    jsPlugins: [...(cloudflare.jsPlugins ?? []), { name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    ignorePatterns: [...cloudflare.ignorePatterns, "demo/**", "tests/lib/static-validators.js"],
    rules: {
      "vite-plus/prefer-vite-plus-imports": "error",

      // Schemas and payloads are arbitrary JSON and typed `any` throughout, including in the public API.
      "typescript/no-explicit-any": "off",
      "typescript/no-unsafe-argument": "off",
      "typescript/no-unsafe-assignment": "off",
      "typescript/no-unsafe-call": "off",
      "typescript/no-unsafe-function-type": "off",
      "typescript/no-unsafe-member-access": "off",
      "typescript/no-unsafe-return": "off",
      "typescript/no-unsafe-type-assertion": "off",

      // Validation behaviour and error text are a public contract. These need their own review.
      "eslint/eqeqeq": "off",
      "eslint/no-prototype-builtins": "off",
      "eslint/preserve-caught-error": "off",
      "typescript/switch-exhaustiveness-check": "off",

      // `oneOf`/`anyOf` branches fail by throwing, so the caught error is often ignored on purpose.
      "eslint/no-empty": ["error", { allowEmptyCatch: true }],
      "eslint/no-unused-vars": ["error", { caughtErrors: "none" }],

      // Style only. Enabling these rewrites many lines and conflicts with open pull requests.
      "eslint/curly": "off",
      "eslint/object-shorthand": "off",
      "eslint/prefer-arrow-callback": "off",
      "eslint/prefer-const": "off",
      "typescript/array-type": "off",
      "unicorn/catch-error-name": "off",
      "unicorn/numeric-separators-style": "off",
      "unicorn/prefer-array-some": "off",
      "unicorn/prefer-at": "off",
      "unicorn/prefer-optional-catch-binding": "off",
      "unicorn/prefer-string-replace-all": "off",
    },
    overrides: [
      {
        // Fixtures, and helpers that load AJV on demand.
        files: ["tests/**", "benchmarks/**"],
        rules: {
          "import/no-namespace": "off",
          "oxc/approx-constant": "off",
          "oxc/no-accumulating-spread": "off",
          "typescript/ban-ts-comment": "off",
          "typescript/no-require-imports": "off",
          "unicorn/consistent-function-scoping": "off",
          "unicorn/prefer-single-call": "off",
          "unicorn/prefer-string-raw": "off",
        },
      },
    ],
  },
});
