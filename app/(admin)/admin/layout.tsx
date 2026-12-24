import { Accueil, Automatisation, Bibliotheque, Boite, Calendrier, Diplome, Membres, Panier, Reglages, Sceau } from "@/components/icones";
import { cache, type ReactNode, Suspense } from "react";
import { AllerAuContenu, BarreLaterale, EnteteBarre, type ProprietesBarre } from "@/components/barre-laterale";
import { OngletsSection } from "@/components/admin/onglets-section";
import { RechercheAdmin } from "@/components/admin/recherche/recherche-admin";
import { ouvrirEspaceEleve } from "@/components/apercu/actions";
import { VoirEnTantQue } from "@/components/apercu/voir-en-tant-que";
import { BarreHaute } from "@/components/barre-haute";
import { classesBarre } from "@/components/fond-barre";
import { type GroupeLiens, GroupesLateraux, NavigationLaterale } from "@/components/liens-navigation";
import { Logo } from "@/components/logo";
import { RaccourcisEspace } from "@/components/raccourcis/raccourcis-espace";
import { ACCUEIL_ELEVE_ADMIN } from "@/lib/apercu";
import { FONCTIONS_PAR_DEFAUT, type Fonctions } from "@/lib/fonctions-base";
import { lireFonctions } from "@/lib/fonctions";
import { NAVIGATION_ADMIN, raccourcisActifs } from "@/lib/raccourcis-navigation";
import { depotsACorriger } from "@/lib/atelier";
import { questionsSansReponse } from "@/lib/commentaires";
import { suggestionsATraiter } from "@/lib/liens";
import { reclamationsATraiter, travailSessions } from "@/lib/qualiopi/a-traiter";
import { adressesSection, type CleSection, type CompteursAdmin, SECTIONS_ADMIN } from "@/lib/sections-admin";
import { exigerAdmin } from "@/lib/session";
import { cn } from "@/lib/utils";

// Navigation de l'administration : 9 entrées au lieu de 19. En tête, l'Accueil (tableau de bord) et « À traiter »
// (questions, livrables, sujets proposés : un seul compteur, la somme ; Qualiopi a le sien) ; puis la gestion de tous les jours ; puis
// l'organisme. Membres, À traiter, Qualiopi et Réglages sont des sections à onglets (lib/sections-admin.ts, rangée
// posée par OngletsSection) : chaque page garde son adresse, l'entrée reste allumée sur toutes. Les compteurs
// s'ajoutent une fois lus, avec ce qu'ils comptent pour les lecteurs d'écran (F-37). Lives et Qualiopi n'y sont que
// quand leur fonction est allumée (/admin/reglages/fonctions, lib/fonctions-base.ts) ; en attendant la lecture, les
// valeurs par défaut.
const groupes = (compteurs: CompteursAdmin = {}, fonctions: Fonctions = FONCTIONS_PAR_DEFAUT): GroupeLiens[] => {
  const aTraiter = SECTIONS_ADMIN.aTraiter.onglets;
  const total = aTraiter.reduce((somme, o) => somme + (compteurs[o.compteur] ?? 0), 0);
  // « À traiter » ouvre le premier onglet qui attend quelque chose (les questions sinon)
  const premier = aTraiter.find((o) => (compteurs[o.compteur] ?? 0) > 0) ?? aTraiter[0];
  return [
    {
      liens: [
        { href: "/admin", libelle: "Accueil", exact: true, aussi: ["/admin/statistiques"], matiere: "jaune", icone: <Accueil /> },
        {
          href: premier.href,
          cle: "a-traiter",
          libelle: "À traiter",
          icone: <Boite />,
          matiere: "bleu",
          aussi: adressesSection("aTraiter"),
          compteur: total,
          compteurEtiquette: "à traiter",
        },
      ],
    },
    {
      titre: "Gestion",
      liens: [
        { href: "/admin/eleves", libelle: "Membres", aussi: adressesSection("membres"), matiere: "vert", icone: <Membres /> },
        { href: "/admin/formations", libelle: "Formations", matiere: "rose", icone: <Bibliotheque /> },
        ...(fonctions.lives ? [{ href: "/admin/evenements", libelle: "Lives", matiere: "bleu" as const, icone: <Calendrier /> }] : []),
        { href: "/admin/offres", libelle: "Offres", matiere: "violet", icone: <Panier /> },
        { href: "/admin/automatisations", libelle: "Automatisations", matiere: "orange", icone: <Automatisation /> },
      ],
    },
    {
      // Pack Qualiopi (sessions, questionnaires, grilles, réclamations, amélioration, veille) et réglages du site
      // (équipe comprise)
      titre: "Organisme",
      liens: [
        ...(fonctions.qualiopi
          ? [
              {
                href: "/admin/qualiopi",
                libelle: "Qualiopi",
                aussi: adressesSection("qualiopi"),
                matiere: "menthe" as const,
                icone: <Sceau />,
                compteur: (compteurs.sessions ?? 0) + (compteurs.reclamations ?? 0),
                compteurEtiquette: "à traiter",
              },
            ]
          : []),
        { href: "/admin/reglages", libelle: "Réglages", aussi: adressesSection("reglages"), matiere: "jaune", icone: <Reglages /> },
      ],
    },
  ];
};
// La même navigation dans la barre latérale et, sous 880 px, dans le tiroir de la barre haute. La recherche (⌘K :
// pages, sessions, élèves, formations, leçons, offres) sous le logo de la barre latérale, et en bouton icône dans la barre haute.
// « Espace élève » ouvre l'espace comme le voit l'élève de test, en un clic (2026-12-10, ouvrirEspaceEleve) ; Ctrl ou ⌘ +
// clic, sans l'action, l'ouvre comme avant (aperçu en cours, sinon le compte de l'admin) : ACCUEIL_ELEVE_ADMIN, puisque
// l'accueil « / » renvoie l'admin lui-même ici.
const barre = (fonctions: Fonctions): ProprietesBarre => ({
  variante: "admin",
  attente: groupes({}, fonctions),
  navigation: <NavigationAdmin />,
  pied: () => ({ href: ACCUEIL_ELEVE_ADMIN, libelle: "Espace élève", icone: <Diplome />, action: ouvrirEspaceEleve }),
  recherche: <RechercheAdmin fonctions={fonctions} />,
});

// Coque : dès 880 px, la page prend le fond de la barre noire et le contenu devient un panneau en retrait de 8 px
// (coins de 12 px, filet, papier), sans filet entre la barre et lui ; sous 880 px, le papier et la barre haute comme
// avant. `espace-admin` règle aussi la densité des contrôles et les surfaces (globals.css). Le panneau rogne
// (overflow-clip, pas hidden : les en-têtes collants restent collants) et toute la page défile, ce qui garde la
// position d'une liste au retour arrière.
const COQUE = "espace-admin min-h-dvh bg-background min-[880px]:grid min-[880px]:grid-cols-[232px_minmax(0,1fr)] min-[880px]:bg-barre-admin";
const PANNEAU =
  "min-[880px]:my-2 min-[880px]:mr-2 min-[880px]:min-h-[calc(100dvh-16px)] min-[880px]:overflow-clip min-[880px]:rounded-[20px] min-[880px]:border min-[880px]:border-line min-[880px]:bg-background";

export default function LayoutAdmin({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense fallback={<CadreEnAttente />}>
      <CadreAdmin>{children}</CadreAdmin>
    </Suspense>
  );
}

// Le cadre (navigation, compteurs) n'apparaît qu'à l'administration : sans session, direction la connexion ;
// pour tout autre visiteur, l'adresse n'existe pas.
async function CadreAdmin({ children }: { children: ReactNode }) {
  await exigerAdmin();
  const fonctions = await lireFonctions();
  const propsBarre = barre(fonctions);
  return (
    <div className={COQUE}>
      <AllerAuContenu />
      <RaccourcisEspace navigation={raccourcisActifs(NAVIGATION_ADMIN, fonctions)} />
      <BarreLaterale {...propsBarre} />
      <div className={cn("@container min-w-0 titres-denses", PANNEAU)}>
        {/* Le cadre n'existe que pour un admin (exigerAdmin) : « Voir en tant que » s'y pose sans autre vérification */}
        <BarreHaute
          {...propsBarre}
          rechercheTelephone={<RechercheAdmin apparence="icone" fonctions={fonctions} />}
          aDroite={<VoirEnTantQue apparence="icone" />}
        />
        {/* Onglets de la section (Membres, À traiter, Qualiopi, Réglages), au-dessus du titre de la page */}
        <Suspense fallback={<OngletsSection coupees={sectionsCoupees(fonctions)} />}>
          <OngletsAvecCompteurs coupees={sectionsCoupees(fonctions)} />
        </Suspense>
        {/* Cible du lien d'évitement : sous la barre haute, que la barre collante ne recouvre pas */}
        <div id="contenu" tabIndex={-1} className="scroll-mt-[61px] outline-none min-[880px]:scroll-mt-0">
          {children}
        </div>
      </div>
    </div>
  );
}

// Le temps de lire la session : la barre et ses liens (sans compteurs ni page courante), le logo dans la barre haute.
// Rien ne lit la session ici : la navigation s'affiche tout de suite, le reste suit.
function CadreEnAttente() {
  return (
    <div className={COQUE} aria-busy="true">
      <p className="sr-only" role="status">
        Chargement…
      </p>
      <aside className={cn("sticky top-0 hidden h-dvh flex-col min-[880px]:flex", classesBarre("admin"))}>
        <EnteteBarre variante="admin" />
        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
          <GroupesLateraux groupes={groupes()} variante="admin" />
        </div>
      </aside>
      <div className={cn("flex h-[60px] items-center border-b border-line px-2 sm:px-3 min-[880px]:hidden", classesBarre("admin"))}>
        <span className="size-11" aria-hidden="true" />
        <Logo href="/admin" compact />
      </div>
      {/* Le panneau vide, pour que la zone de contenu ne passe pas au noir pendant l'attente */}
      <div className={cn("hidden min-[880px]:block", PANNEAU)} aria-hidden="true" />
    </div>
  );
}

// Les compteurs sont un confort : s'ils ne se lisent pas, la navigation s'affiche sans eux.
// Lus une fois par requête pour la barre latérale et le tiroir.
const compteursNavigation = cache((): Promise<CompteursAdmin> =>
  Promise.all([questionsSansReponse(), depotsACorriger(), suggestionsATraiter(), travailSessions(), reclamationsATraiter()])
    .then(([commentaires, ateliers, suggestions, { feuilles, conventions, factures }, reclamations]) => ({
      commentaires,
      ateliers,
      suggestions,
      sessions: feuilles.nombre + conventions.nombre + factures.nombre,
      reclamations,
    }))
    .catch((erreur) => {
      console.error("[navigation] compteurs non lus", erreur);
      return {};
    }),
);

// Section dont la fonction est coupée (/admin/reglages/fonctions) : pas de rangée d'onglets sur ses pages.
const sectionsCoupees = (fonctions: Fonctions): CleSection[] => (fonctions.qualiopi ? [] : ["qualiopi"]);

async function OngletsAvecCompteurs({ coupees }: { coupees: CleSection[] }) {
  return <OngletsSection compteurs={await compteursNavigation()} coupees={coupees} />;
}

async function NavigationAdmin() {
  const [compteurs, fonctions] = await Promise.all([compteursNavigation(), lireFonctions()]);
  return <NavigationLaterale variante="admin" groupes={groupes(compteurs, fonctions)} />;
}
