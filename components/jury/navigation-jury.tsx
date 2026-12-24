import { connection } from "next/server";
import { cache } from "react";
import { heure } from "@/components/admin/qualiopi/sessions/format";
import { type ProprietesBarre, ContenuBarre } from "@/components/barre-laterale";
import { classesBarre } from "@/components/fond-barre";
import { Formateur, Reglages, Sceau } from "@/components/icones";
import { type GroupeLiens, type LienBarre, NavigationLaterale } from "@/components/liens-navigation";
import { Logo } from "@/components/logo";
import { TiroirNavigation } from "@/components/tiroir-navigation";
import { mesPassages, resteAFaire } from "@/lib/qualiopi/jury/mes-passages";
import { utilisateurReel } from "@/lib/session";
import { cn } from "@/lib/utils";

// Navigation de l'espace jury (app/(jury)/jury/layout.tsx) : « Mes passages » (compteur : grilles à noter ou à signer),
// « Mes sessions » pour un formateur juré, puis les passages du jour pour y aller d'un clic pendant une journée
// d'épreuves. Mêmes composants que l'espace formateur (barre claire), sans recherche.
const MES_PASSAGES: LienBarre = { href: "/jury", libelle: "Mes passages", exact: true, matiere: "menthe", icone: <Sceau /> };
const MES_SESSIONS: LienBarre = { href: "/formateur", libelle: "Mes sessions", exact: true, matiere: "jaune", icone: <Formateur /> };
export const GROUPES_ATTENTE_JURY: GroupeLiens[] = [{ liens: [MES_PASSAGES] }];

// Lus une fois par requête pour la barre latérale et le tiroir
const passagesDuMenu = cache(async () => {
  const utilisateur = await utilisateurReel();
  if (!utilisateur) return null;
  await connection();
  return { role: utilisateur.role, passages: await mesPassages(utilisateur.id, new Date()) };
});

async function NavigationJury() {
  const lu = await passagesDuMenu().catch((erreur: unknown) => {
    console.error("[navigation] passages du juré non lus", erreur);
    return null;
  });
  const p = lu?.passages;
  const aFinir = p ? [...p.aujourdhui, ...p.aNoter].filter((x) => resteAFaire(x.etat)).length : 0;
  return (
    <NavigationLaterale
      variante="eleve"
      groupes={[
        {
          liens: [
            { ...MES_PASSAGES, compteur: aFinir || undefined, compteurEtiquette: aFinir > 1 ? "grilles à finir" : "grille à finir" },
            ...(lu?.role === "FORMATEUR" ? [MES_SESSIONS] : []),
          ],
        },
        {
          titre: "Aujourd’hui",
          liens: (p?.aujourdhui ?? []).map((x) => ({ href: `/jury/passages/${x.id}`, libelle: x.debut ? `${heure(x.debut)} · ${x.candidat}` : x.candidat })),
          indisponible: lu ? undefined : "Passages indisponibles, rechargez la page",
        },
      ]}
    />
  );
}

export const BARRE_JURY: ProprietesBarre = {
  variante: "eleve",
  attente: GROUPES_ATTENTE_JURY,
  navigation: <NavigationJury />,
  // Un admin juré repasse à l'administration ; un juré extérieur n'a pas d'autre espace
  pied: (role) => (role === "ADMIN" ? { href: "/admin", libelle: "Administration", icone: <Reglages /> } : null),
};

// Barre haute sous 880 px : bouton du menu (le tiroir porte la même barre) et logo, sans recherche
export function BarreHauteJury() {
  return (
    <header className={cn("sticky top-0 z-40 border-b border-line min-[880px]:hidden", classesBarre("eleve"))}>
      <div className="flex h-[60px] items-center gap-1.5 px-2 sm:px-3">
        <TiroirNavigation variante="eleve">
          <ContenuBarre {...BARRE_JURY} />
        </TiroirNavigation>
        <Logo compact href="/jury" />
      </div>
    </header>
  );
}
