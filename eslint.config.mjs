import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// The French Typography Rule : dans un texte d'interface, jamais d'espace ordinaire avant « : ; ! ? % » ni après « « »
// (le signe partirait seul à la ligne). FINE et INSECABLE de lib/typographie.ts, ou typographie (revue E-79).
const ESPACE_ORDINAIRE = "/[^\\s\\u202f\\u00a0] [:;!?%»]|« /";
const MESSAGE_TYPOGRAPHIE = "Espace ordinaire avant « : ; ! ? % » ou dans « » : utilisez FINE de lib/typographie.ts (The French Typography Rule).";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["app/**/*.tsx", "components/**/*.tsx"],
    rules: {
      "no-restricted-syntax": [
        "error",
        { selector: `Literal[value=${ESPACE_ORDINAIRE}]`, message: MESSAGE_TYPOGRAPHIE },
        { selector: `TemplateElement[value.raw=${ESPACE_ORDINAIRE}]`, message: MESSAGE_TYPOGRAPHIE },
        { selector: `JSXText[value=${ESPACE_ORDINAIRE}]`, message: MESSAGE_TYPOGRAPHIE },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Site de présentation, projet à part
    "site/**",
  ]),
]);

export default eslintConfig;
