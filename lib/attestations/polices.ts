import "server-only";
import path from "node:path";
import { Font } from "@react-pdf/renderer";

// Polices de l'attestation de l'élève : Instrument Sans pour le texte, Geist Mono pour les
// étiquettes (@fontsource, sous-ensembles latin et latin étendu, en WOFF que React PDF lit ; les fichiers sont lus depuis
// node_modules, next.config.ts les joint à la sortie standalone de la route /api/compte/attestations).
//
// Même précaution que le socle Qualiopi (lib/qualiopi/documents/commun.tsx) : une seule inscription par processus, le
// drapeau vit sur globalThis (une famille enregistrée deux fois rend le texte du PDF illisible au copier-coller).

const fichier = (paquet: string, nom: string) => path.join(process.cwd(), "node_modules", "@fontsource", paquet, "files", nom);

export const TEXTE = ["Instrument", "InstrumentExt"];
export const MONO = ["GeistMono", "GeistMonoExt"];

const DRAPEAU = Symbol.for("lms.attestations.polices");
function enregistrer() {
  const global = globalThis as { [DRAPEAU]?: boolean };
  if (global[DRAPEAU]) return;
  const familles = [
    ["Instrument", "instrument-sans", "instrument-sans-latin", [400, 500, 600]],
    ["InstrumentExt", "instrument-sans", "instrument-sans-latin-ext", [400, 500, 600]],
    ["GeistMono", "geist-mono", "geist-mono-latin", [400]],
    ["GeistMonoExt", "geist-mono", "geist-mono-latin-ext", [400]],
  ] as const;
  for (const [famille, paquet, prefixe, graisses] of familles) {
    const existante = (Font.getRegisteredFonts() as Record<string, { sources: unknown[] } | undefined>)[famille];
    if (existante) existante.sources.length = 0;
    Font.register({
      family: famille,
      fonts: graisses.map((g) => ({ src: fichier(paquet, `${prefixe}-${g}-normal.woff`), fontWeight: g })),
    });
  }
  // Pas de césure : un nom ou un intitulé ne se coupe pas au milieu d'un mot
  Font.registerHyphenationCallback((mot) => [mot]);
  global[DRAPEAU] = true;
}
enregistrer();
