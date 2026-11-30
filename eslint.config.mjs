import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

/*
 * Charlotte Design System rules (CLAUDE.md) that are a fixed pattern, so a check enforces them
 * rather than a reviewer. Each matches a string or template literal in TS/TSX.
 */
const DEFAULT_PALETTE =
  "(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia)";
const COLOUR_UTILITY = "(bg|text|border|ring|outline|fill|stroke|divide|from|via|to|accent|caret|decoration|shadow)";

const designSystem = {
  files: ["**/*.{ts,tsx}"],
  ignores: ["components/TextLink.tsx"],
  rules: {
    "no-restricted-syntax": [
      "error",
      ...["Literal", "TemplateElement"].flatMap((node) => {
        const value = node === "Literal" ? "value" : "value.raw";
        const match = (pattern) => `${node}[${value}=/${pattern}/]`;
        return [
          {
            selector: match(String.raw`(^|\s)link-wipe(\s|$)`),
            message: "Use <TextLink> (components/TextLink.tsx) instead of writing `link-wipe` by hand.",
          },
          {
            selector: match(String.raw`(^|[\s:])${COLOUR_UTILITY}-(white|black|${DEFAULT_PALETTE}-\d{2,3})(\s|$)`),
            message: "Tailwind's default palette is not part of the Charlotte Design System: use the tokens in app/globals.css (ground, surface, ink, muted, line, pink, rose, ...).",
          },
          {
            selector: match(String.raw`(^|[\s:])${COLOUR_UTILITY}-\[#[0-9a-fA-F]{3,8}\]`),
            message: "No raw hex in class names: use a token from app/globals.css, or `style` for colours that come from data.",
          },
        ];
      }),
    ],
  },
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  designSystem,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Playwright output:
    "playwright-report/**",
    "test-results/**",
  ]),
]);

export default eslintConfig;
