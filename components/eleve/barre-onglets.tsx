import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ContenuBarre } from "@/components/barre-laterale";
import { BarreOngletsClient, OngletLives, OngletParcours } from "@/components/eleve/barre-onglets-client";
import { BARRE_ELEVE } from "@/components/eleve/navigation-eleve";
import { Compteur, PastilleLive } from "@/components/liens-navigation";
import { liveDuMenu } from "@/lib/liens";
import { aDesInscriptions, demarchesDues, parcoursDe } from "@/lib/qualiopi/parcours";
import { voitLesLives } from "@/lib/public-lives";
import { utilisateurNavigation } from "@/lib/session";

// Barre d'onglets du bas de l'espace élève au téléphone (components/eleve/barre-onglets-client.tsx). Le serveur lui
// donne le contenu du tiroir « Menu » (le même que la barre latérale) et l'onglet Lives avec sa pastille « en direct »,
// pour l'élève qui a accès aux lives seulement (2026-12-05). L'onglet lit la session : sous <Suspense> (Next 16,
// cacheComponents), la barre s'affiche d'abord sans lui.
export function BarreOnglets() {
  return (
    <BarreOngletsClient
      menu={<ContenuBarre {...BARRE_ELEVE} />}
      parcours={
        <Suspense fallback={null}>
          <OngletParcoursServeur />
        </Suspense>
      }
      lives={
        <Suspense fallback={null}>
          <OngletLivesServeur />
        </Suspense>
      }
    />
  );
}

// Comme dans la barre latérale (components/eleve/navigation-eleve.tsx) : « Lives » pour l'élève qui y a accès
// (lib/public-lives.ts), avec la pastille d'un live en cours ou qui commence dans moins de 15 minutes, lue une fois par
// requête (cache de React, partagé avec la barre et le tiroir), puis tenue à jour dans le navigateur. Une lecture en
// échec est un confort perdu : pas d'onglet (« Lives » reste dans le tiroir si la barre latérale l'a lu), ou une
// pastille qui repart d'une lecture vide et se relit d'elle-même ; sans session, rien.
async function OngletLivesServeur() {
  const utilisateur = await utilisateurNavigation().catch(sansErreur("session non lue", null));
  if (!utilisateur) return null;
  if (!(await voitLesLives(utilisateur).catch(sansErreur("accès aux lives non lu", false)))) return null;
  const live = await liveDuMenu(utilisateur).catch(sansErreur("lives non lus", null));
  return <OngletLives pastille={<PastilleLive donnee={live} />} />;
}

// « Parcours », pour le stagiaire inscrit à une session (même règle que « Mon parcours » dans la barre latérale).
async function OngletParcoursServeur() {
  const utilisateur = await utilisateurNavigation().catch(sansErreur("session non lue", null));
  if (!utilisateur || !(await aDesInscriptions(utilisateur.id).catch(sansErreur("inscriptions non lues", false)))) return null;
  // Les dates décident de ce qui est dû
  await connection();
  const parcours = await parcoursDe(utilisateur.id).catch(sansErreur("parcours non lu", []));
  const dues = parcours.reduce((n, p) => n + demarchesDues(p), 0);
  return <OngletParcours pastille={dues ? <Compteur valeur={dues} etiquette="à faire" /> : null} />;
}

// Les signaux internes de Next (rendu dynamique, redirection) repartent tels quels ; le reste est journalisé.
function sansErreur<T>(quoi: string, defaut: T) {
  return (erreur: unknown) => {
    unstable_rethrow(erreur);
    console.error(`[barre d'onglets] ${quoi}`, erreur);
    return defaut;
  };
}
