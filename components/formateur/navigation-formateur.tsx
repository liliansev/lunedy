import { cache } from "react";
import { type ProprietesBarre, ContenuBarre } from "@/components/barre-laterale";
import { classesBarre } from "@/components/fond-barre";
import { Compte, Formateur, Reglages, Sceau } from "@/components/icones";
import { type GroupeLiens, type LienBarre, NavigationLaterale } from "@/components/liens-navigation";
import { Logo } from "@/components/logo";
import { TiroirNavigation } from "@/components/tiroir-navigation";
import { mesSessions } from "@/lib/qualiopi/formateur";
import { aDesPassagesDeJury } from "@/lib/qualiopi/jury/mes-passages";
import { utilisateurReel } from "@/lib/session";
import { cn } from "@/lib/utils";

// Navigation de l'espace formateur (app/(formateur)/formateur/layout.tsx) : « Mes sessions » et « Mon profil » (et
// « Jury » pour un formateur désigné juré d'un passage d'épreuve), puis les sessions en cours et à venir pour y aller
// d'un clic (le compteur dit les créneaux à signer maintenant). Mêmes composants que l'espace élève (barre claire),
// sans recherche.
const MES_SESSIONS: LienBarre = { href: "/formateur", libelle: "Mes sessions", exact: true, matiere: "jaune", icone: <Formateur /> };
const MON_PROFIL: LienBarre = { href: "/formateur/profil", libelle: "Mon profil", exact: true, matiere: "bleu", icone: <Compte /> };
const JURY: LienBarre = { href: "/jury", libelle: "Jury", matiere: "menthe", icone: <Sceau /> };
export const GROUPES_ATTENTE: GroupeLiens[] = [{ liens: [MES_SESSIONS, MON_PROFIL] }];

// Lues une fois par requête pour la barre latérale et le tiroir
const sessionsDuMenu = cache(async () => {
  const utilisateur = await utilisateurReel();
  if (!utilisateur) return [];
  return mesSessions(utilisateur.id);
});

// Juré d'au moins un passage (espace /jury) ? Une lecture en échec n'ôte que le lien.
const juryDuMenu = cache(async () => {
  const utilisateur = await utilisateurReel();
  if (!utilisateur) return false;
  return aDesPassagesDeJury(utilisateur.id).catch((erreur: unknown) => {
    console.error("[navigation] passages de jury non lus", erreur);
    return false;
  });
});

async function NavigationFormateur() {
  const [sessions, jure] = await Promise.all([
    sessionsDuMenu().catch((erreur: unknown) => {
      console.error("[navigation] sessions du formateur non lues", erreur);
      return null;
    }),
    juryDuMenu(),
  ]);
  const actives = sessions?.filter((s) => s.etat !== "passee") ?? [];
  return (
    <NavigationLaterale
      variante="eleve"
      groupes={[
        { liens: jure ? [MES_SESSIONS, MON_PROFIL, JURY] : [MES_SESSIONS, MON_PROFIL] },
        {
          titre: "Sessions",
          liens: actives.map((s) => ({
            href: `/formateur/sessions/${s.id}`,
            libelle: s.nom,
            compteur: s.aSigner || undefined,
            compteurEtiquette: s.aSigner > 1 ? "créneaux à signer" : "créneau à signer",
          })),
          indisponible: sessions ? undefined : "Sessions indisponibles, rechargez la page",
        },
      ]}
    />
  );
}

export const BARRE_FORMATEUR: ProprietesBarre = {
  variante: "eleve",
  attente: GROUPES_ATTENTE,
  navigation: <NavigationFormateur />,
  // Un admin qui anime une session repasse à l'administration ; un formateur n'a pas d'autre espace
  pied: (role) => (role === "ADMIN" ? { href: "/admin", libelle: "Administration", icone: <Reglages /> } : null),
};

// Barre haute sous 880 px : bouton du menu (le tiroir porte la même barre) et logo, sans recherche
export function BarreHauteFormateur() {
  return (
    <header className={cn("sticky top-0 z-40 border-b border-line min-[880px]:hidden", classesBarre("eleve"))}>
      <div className="flex h-[60px] items-center gap-1.5 px-2 sm:px-3">
        <TiroirNavigation variante="eleve">
          <ContenuBarre {...BARRE_FORMATEUR} />
        </TiroirNavigation>
        <Logo compact href="/formateur" />
      </div>
    </header>
  );
}
