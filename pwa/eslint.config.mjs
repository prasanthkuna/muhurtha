import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const ARTWORK_ALLOWLIST = [
  "graha-icon.tsx",
  "rashi.ts",
  "lord-medallion.tsx",
  "render-card.ts",
];

const BAD_CSS_RE =
  /\b(?:bg|text|border|ring|from|to|via)-\[#[0-9a-fA-F]{3,8}\]|#25D366|\btext-\[[0-9]+(?:\.[0-9]+)?px\]/;

const centralCssPlugin = {
  rules: {
    "no-hardcoded-css": {
      meta: {
        type: "problem",
        docs: {
          description:
            "Enforce Muhurtha central CSS tokens in globals.css instead of hardcoded hex Tailwind classes or pixel text sizes.",
        },
        schema: [],
      },
      create(context) {
        const filename = context.filename || "";
        if (ARTWORK_ALLOWLIST.some((f) => filename.endsWith(f))) return {};
        const check = (node, val) => {
          if (typeof val !== "string") return;
          const m = BAD_CSS_RE.exec(val);
          if (m) {
            context.report({
              node,
              message:
                "Hardcoded CSS token '" +
                m[0] +
                "' bypasses Muhurtha's central CSS system (globals.css). Use semantic design tokens instead.",
            });
          }
        };
        return {
          Literal(node) {
            check(node, node.value);
          },
          TemplateElement(node) {
            check(node, node.value && node.value.raw);
          },
        };
      },
    },
  },
};

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    files: ["src/**/*.{ts,tsx}"],
    plugins: { muhurtha: centralCssPlugin },
    rules: {
      "muhurtha/no-hardcoded-css": "error",
    },
  },
  {
    ignores: [
      "node_modules/**",
      ".next/**",
      "out/**",
      "build/**",
      "next-env.d.ts",
    ],
  },
];

export default eslintConfig;
