import { defineConfig, envField } from "astro/config";

// Site statique, sans serveur : le dossier dist/ se dépose chez n'importe quel hébergeur.
// L'image de partage et le lien canonique dépendent de « site ».
export default defineConfig({
  site: "https://lunedy.fr",
  output: "static",
  trailingSlash: "never",
  build: { format: "file" },
  // Voir src/donnees/ouverture.ts
  env: { schema: { SITE_OUVERT: envField.string({ context: "server", access: "public", default: "0" }) } },
  devToolbar: { enabled: false },
});
