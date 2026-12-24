import { defineConfig } from "astro/config";

// Site statique, sans serveur : le dossier dist/ se dépose chez n'importe quel hébergeur.
// Une fois le nom de domaine choisi, ajouter ici : site: "https://…" (image de partage et lien canonique en dépendent).
export default defineConfig({
  output: "static",
  devToolbar: { enabled: false },
});
