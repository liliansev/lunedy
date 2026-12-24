import type { NextConfig } from "next";

// Les heures se lisent à Paris, quel que soit le fuseau de la machine (le Dockerfile pose déjà TZ ; `pnpm dev` et
// `pnpm start` le tiennent d'ici).
process.env.TZ ||= "Europe/Paris";

// Marque blanche : valeurs de la construction, recopiées pour les modules qui n'ont ni le serveur ni le contexte de la
// marque (lib/marque-base.ts, marqueDuBuild). Aucune n'est un secret. Le Dockerfile les reçoit en arguments de construction.
const MARQUE = /^(MARQUE_|FONCTION_)|^(STRIPE_PORTAIL_URL|BETTER_AUTH_URL|EMAIL_FROM)$/;
const valeursMarque = Object.fromEntries(Object.entries(process.env).filter(([cle, valeur]) => MARQUE.test(cle) && valeur?.trim()));

const nextConfig: NextConfig = {
  // Serveur Node autonome, empaqueté dans l'image Docker
  output: "standalone",
  env: { NEXT_PUBLIC_MARQUE: JSON.stringify(valeursMarque) },
  cacheComponents: true,
  // En développement, l'indicateur de Next recouvrait le compte en bas de la barre latérale
  devIndicators: { position: "bottom-right" },
  partialPrefetching: true,
  // Documents Qualiopi (lib/qualiopi/documents) : la police Inter est lue depuis node_modules au moment du rendu, hors de
  // ce que le traçage voit ; on la joint à la sortie standalone. @react-pdf/renderer est externe par défaut dans Next.
  outputFileTracingIncludes: {
    // Actions qui produisent un PDF : convention envoyée à signer, puis exemplaire signé
    "/admin/sessions/**": [
      "./node_modules/@fontsource/inter/files/inter-latin-{400,700}-{normal,italic}.woff",
      "./node_modules/@fontsource/inter/files/inter-latin-ext-{400,700}-{normal,italic}.woff",
    ],
    "/api/qualiopi/**": [
      "./node_modules/@fontsource/inter/files/inter-latin-{400,700}-{normal,italic}.woff",
      "./node_modules/@fontsource/inter/files/inter-latin-ext-{400,700}-{normal,italic}.woff",
    ],
    // Attestations que l'élève édite lui-même (lib/attestations/polices.ts) : polices
    "/api/compte/attestations": [
      "./node_modules/@fontsource/instrument-sans/files/instrument-sans-latin-{400,500,600}-normal.woff",
      "./node_modules/@fontsource/instrument-sans/files/instrument-sans-latin-ext-{400,500,600}-normal.woff",
      "./node_modules/@fontsource/geist-mono/files/geist-mono-latin-400-normal.woff",
      "./node_modules/@fontsource/geist-mono/files/geist-mono-latin-ext-400-normal.woff",
    ],
  },
  // Pas d'en-tête « X-Powered-By: Next.js »
  poweredByHeader: false,
  // En-têtes de sécurité posés par l'application, quel que soit le proxy devant elle. HSTS aussi : un navigateur ne le
  // retient que s'il arrive en HTTPS, il est donc sans effet en développement. Les pages ne s'affichent dans un cadre
  // que sur le même site ; la règle complète des pages (scripts, cadres, formulaires) est posée par proxy.ts.
  async headers() {
    return [
      {
        source: "/:chemin*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          // Un autre site qui ouvre la plateforme dans un onglet ne garde pas la main dessus
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
        ],
      },
      // Départ vers le paiement (lien Stripe ou vitrine de la boutique Creem, où renvoie aussi /catalogue) : sans référent.
      // Creem n'accepte qu'un site déclaré par boutique (2026-12-19), et celui de la plateforme ne l'est pas. La dernière
      // règle qui pose un en-tête l'emporte sur la précédente.
      ...["/acheter/:formule", "/catalogue"].map((source) => ({ source, headers: [{ key: "Referrer-Policy", value: "no-referrer" }] })),
    ];
  },
  // Un fichier de page que cette version n'a pas vient sans doute d'une autre : deuxième chance dans le dossier commun
  async rewrites() {
    return { beforeFiles: [], afterFiles: [], fallback: [{ source: "/_next/static/:chemin*", destination: "/api/fichiers-page/:chemin*" }] };
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
