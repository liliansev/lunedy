import { FINE } from "@/lib/typographie";

// Version d'un contenu de leçon (texte Markdown, ou `Lecon.donnees` : questions, étapes, consigne, compétences,
// chapitres) : la valeur telle qu'elle est en base, écrite sous une forme canonique (clés triées, `undefined` retiré,
// texte vide et absence confondus). Partagé par le navigateur et le serveur : l'éditeur envoie la version d'où il
// part avec chaque enregistrement, et le serveur refuse d'écrire si la base a changé entre-temps (autre onglet, autre
// administrateur) ; le brouillon d'une leçon publiée garde aussi cette version, pour savoir au retour s'il en part.
export function versionCanonique(valeur: unknown): string {
  if (valeur === undefined || valeur === null || valeur === "") return "null";
  return JSON.stringify(valeur, (_cle, v: unknown) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, (v as Record<string, unknown>)[k]]),
        )
      : v,
  );
}

// Le serveur compare la base à la version envoyée ; une version absente (éditeur sans version connue) ne bloque rien.
export function memeVersion(enBase: unknown, envoyee: unknown) {
  return envoyee === undefined || versionCanonique(enBase) === versionCanonique(envoyee);
}

export const MODIFIEE_AILLEURS = `Ce contenu a été modifié ailleurs entre-temps (un autre onglet${FINE}?)${FINE}: rechargez la page pour repartir de la version en ligne. Votre saisie reste gardée.`;
