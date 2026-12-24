import { connection } from "next/server";
import { Accueil, Bouee, Calendrier, Carnet, Dossier, Espace, Panier, Reglages, Sceau } from "@/components/icones";
import type { ProprietesBarre } from "@/components/barre-laterale";
import { IconeLien, ouvreUnOnglet } from "@/components/eleve/aide/icone-lien";
import { PastilleFormation } from "@/components/eleve/pastille-formation";
import { RechercheLaterale } from "@/components/eleve/recherche-laterale";
import { type GroupeLiens, type LienBarre, NavigationLaterale } from "@/components/liens-navigation";
import { catalogueOuvert } from "@/lib/boutique";
import { vitrineCreem } from "@/lib/creem";
import { formationsDuMenu } from "@/lib/catalogue";
import { espacesDuMenu } from "@/lib/espace-offre";
import { liensVisibles, liveDuMenu } from "@/lib/liens";
import { voitLesLives } from "@/lib/public-lives";
import { aDesInscriptions, demarchesDues, parcoursDe } from "@/lib/qualiopi/parcours";
import { utilisateurNavigation } from "@/lib/session";

// Navigation de l'espace élève, une seule source pour la barre latérale et le tiroir de la barre d'onglets
// (app/(eleve)/layout.tsx) et pour le tiroir de la leçon (components/lecon/menu-lecon.tsx). Même logique que
// l'administration depuis le 2026-12-10 : un groupe de tête court (Accueil, puis Mon parcours, Lives et Catalogue quand
// ils ont lieu d'être), puis des groupes titrés : « Mes formations », « Mes espaces » (bootcamps), « Bibliothèque » (ce
// que l'élève retrouve de toutes ses leçons) et « Liens » (réglés dans /admin/reglages). L'aide passe au pied,
// au-dessus du compte, comme « Espace élève » dans l'admin. « Lives » n'est là que pour l'élève qui y a accès
// (lib/public-lives.ts, voitLesLives), et « Catalogue » (/catalogue) dès qu'une offre publiée est en vente. Avec la
// vitrine de la boutique Creem (2026-12-19, lib/creem.ts), « Nos autres formations » l'ouvre à la place, dans un nouvel
// onglet.
const ACCUEIL: LienBarre = { href: "/", libelle: "Accueil", exact: true, matiere: "jaune", icone: <Accueil /> };
const LIVES: LienBarre = { href: "/evenements", libelle: "Lives", matiere: "bleu", icone: <Calendrier /> };
const CATALOGUE: LienBarre = { href: "/catalogue", libelle: "Catalogue", matiere: "violet", icone: <Panier /> };
const AIDE: LienBarre = { href: "/aide", libelle: "Aide", icone: <Bouee /> };
// 2026-12-06 : les fichiers de toutes ses leçons, et ses notes, marque-pages et questions réunis ; pour qui suit au
// moins une formation.
const RESSOURCES: LienBarre = { href: "/ressources", libelle: "Ressources", matiere: "vert", icone: <Dossier /> };
const NOTES: LienBarre = { href: "/carnet", libelle: "Mes notes", matiere: "rose", icone: <Carnet /> };
// « Mes documents » (2026-12-10) est devenu l'onglet « Attestations » de Mon compte le 2026-12-11. Qualiopi : seulement
// pour un élève inscrit à au moins une session (lib/qualiopi/parcours.ts)
const PARCOURS: LienBarre = { href: "/parcours", libelle: "Mon parcours", matiere: "menthe", icone: <Sceau /> };

// En attendant la lecture de l'élève (et sans session) : ce que tout le monde a.
const PRINCIPAL: GroupeLiens = { liens: [ACCUEIL] };
const ADMINISTRATION: LienBarre = { href: "/admin", libelle: "Administration", icone: <Reglages /> };

export const BARRE_ELEVE: ProprietesBarre = {
  variante: "eleve",
  attente: [PRINCIPAL],
  navigation: <NavigationEleve />,
  recherche: <RechercheLaterale />,
  pied: (role) => (role === "ADMIN" ? [AIDE, ADMINISTRATION] : [AIDE]),
};

// Les lectures de la navigation sont un confort : si l'une échoue, la navigation s'affiche sans elle (la page d'accueil
// montre aussi les formations, la page d'aide les liens, la page des lives le direct). Les formations et les espaces
// disent leur absence (le groupe ne disparaît pas en silence) ; la pastille des lives se relit d'elle-même.
function sansErreur<T>(quoi: string, defaut: T) {
  return (erreur: unknown) => {
    console.error(`[navigation] ${quoi} non lus`, erreur);
    return defaut;
  };
}

// Les formations de l'élève et leur avancée, pour y aller d'un clic ; celle où il se trouve est en évidence. Ses espaces
// (/espaces/<clé> : groupes donnés par une offre ou réglés en bootcamp), s'il en a, actifs sur leur page. Puis les liens visibles pour lui (communauté, contact, outils), ouverts dans un nouvel onglet. « Lives » s'il y a accès, avec la pastille « en direct »
// quand un live qu'il voit est en cours ou commence dans moins de 15 minutes (tenue à jour dans le navigateur,
// components/liens-navigation.tsx). Chaque lecture est faite une fois par requête (cache de React) : la barre et le
// tiroir les affichent tous deux.
async function NavigationEleve() {
  const utilisateur = await utilisateurNavigation();
  if (!utilisateur) return <NavigationLaterale variante="eleve" groupes={[PRINCIPAL]} />;
  const vitrine = vitrineCreem();
  const [formations, espaces, liens, lives, catalogue, inscrit] = await Promise.all([
    formationsDuMenu(utilisateur.id).catch(sansErreur("formations", null)),
    espacesDuMenu(utilisateur.id).catch(sansErreur("espaces", null)),
    liensVisibles(utilisateur).catch(sansErreur("liens", [])),
    voitLesLives(utilisateur).catch(sansErreur("accès aux lives", false)),
    vitrine ? Promise.resolve(false) : catalogueOuvert().catch(sansErreur("catalogue", false)),
    aDesInscriptions(utilisateur.id).catch(sansErreur("inscriptions", false)),
  ]);
  // Même compte que l'onglet Parcours du téléphone (components/eleve/barre-onglets.tsx) ; les dates décident de ce qui est dû
  if (inscrit) await connection();
  const dues = inscrit ? (await parcoursDe(utilisateur.id).catch(sansErreur("parcours", []))).reduce((n, p) => n + demarchesDues(p), 0) : 0;
  const live = lives ? await liveDuMenu(utilisateur).catch(sansErreur("lives", null)) : null;
  // Formations illisibles : les entrées restent (les pages disent elles-mêmes s'il n'y a rien)
  const suit = formations === null || formations.length > 0;
  return (
    <NavigationLaterale
      variante="eleve"
      groupes={[
        {
          liens: [
            ACCUEIL,
            ...(inscrit ? [{ ...PARCOURS, compteur: dues, compteurEtiquette: "à faire" }] : []),
            ...(lives ? [{ ...LIVES, live }] : []),
            ...(vitrine
              ? [{ href: vitrine, libelle: "Nos autres formations", externe: true, nouvelOnglet: true, matiere: "violet" as const, icone: <Panier /> }]
              : []),
            ...(catalogue ? [CATALOGUE] : []),
          ],
        },
        {
          titre: "Mes formations",
          // Sans pourcentage (2026-11-13) : l'avancée se lit une fois, sur l'accueil et la page de la formation. Chaque
          // formation a sa pastille, la même que sur l'accueil et Mon compte.
          liens:
            formations?.map((f) => ({
              href: `/formations/${f.slug}`,
              libelle: f.titre,
              icone: <PastilleFormation taille="sm" titre={f.titre} motTitre={f.motTitre} couleur={f.couleur} />,
            })) ?? [],
          indisponible: formations ? undefined : "Formations indisponibles, rechargez la page",
        },
        {
          titre: "Mes espaces",
          // Une icône d'espace (celle de « Mon espace » après un achat) : ce ne sont pas des formations, qui ont leur carré
          liens: espaces?.map((e) => ({ href: `/espaces/${e.cle}`, libelle: e.nom, matiere: "orange", icone: <Espace /> })) ?? [],
          indisponible: espaces ? undefined : "Espaces indisponibles, rechargez la page",
        },
        // Ce que l'élève retrouve de toutes ses leçons : fichiers, notes et questions
        ...(suit ? [{ titre: "Bibliothèque", liens: [RESSOURCES, NOTES] }] : []),
        {
          titre: "Liens",
          liens: liens.map((l) => ({
            cle: l.id,
            href: l.url,
            libelle: l.libelle,
            externe: true,
            nouvelOnglet: ouvreUnOnglet(l.url),
            icone: <IconeLien url={l.url} />,
          })),
        },
      ]}
    />
  );
}
