import "server-only";
import { connection } from "next/server";
import { cache } from "react";
import { type CleFonction, FONCTIONS_PAR_DEFAUT, type Fonctions } from "@/lib/fonctions-base";
import { organismeCourant, organismeOuNull } from "@/lib/organisme/contexte";
import { horsOffre, selonOffre } from "@/lib/organisme/offre-hebergee";
import { lireReglages, lireReglagesEnBase } from "@/lib/reglages";

// Fonctions allumées ou coupées depuis l'administration (lib/fonctions-base.ts). Lues avec les réglages du site
// (lib/reglages.ts) : même cache, invalidé à chaque enregistrement (updateTag). Une lecture qui échoue rend les valeurs
// par défaut, journalisées : une page ne tombe pas parce que ce réglage ne se lit pas. L'offre de l'organisme passe après
// le réglage et hors du cache (lib/organisme/offre-hebergee.ts) : ce qu'elle ne comprend pas est coupé.

// Pendant une requête (pages, actions, routes) : lu une fois par requête, dans le cache des réglages. Hors requête (une
// étape d'automatisation qui passe par lib/evenements.ts pendant un tour), le cache refuse : lecture directe en base.
export const lireFonctions = cache(async (): Promise<Fonctions> => {
  // À la préparation d'une page partagée par tous les organismes, aucun n'est encore connu : attendre la requête, plutôt
  // que de figer les valeurs par défaut dans la page de chacun
  if (!organismeOuNull()) await connection();
  return selonOffre(organismeCourant(), await reglees());
});

async function reglees(): Promise<Fonctions> {
  try {
    return (await lireReglages()).fonctions;
  } catch {
    return (
      (
        await lireReglagesEnBase().catch((erreur: unknown) => {
          console.error("[fonctions] réglage non lu, valeurs par défaut", erreur);
          return null;
        })
      )?.fonctions ?? FONCTIONS_PAR_DEFAUT
    );
  }
}

export const fonctionActive = async (cle: CleFonction) => (await lireFonctions())[cle];

// Hors requête (tours lancés par instrumentation.ts : rappels des lives), sans cache : « use cache » n'y fonctionne pas.
export async function fonctionActiveEnBase(cle: CleFonction) {
  if (horsOffre(organismeCourant()).includes(cle)) return false;
  try {
    return (await lireReglagesEnBase()).fonctions[cle];
  } catch (erreur) {
    console.error(`[fonctions] réglage non lu (${cle}), valeur par défaut`, erreur);
    return FONCTIONS_PAR_DEFAUT[cle];
  }
}
