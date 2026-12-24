import { ArrowLeft, Hourglass, Lock, Play } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { after } from "next/server";
import type { ReactNode } from "react";
import { VoirEnTantQueAdmin } from "@/components/apercu/voir-en-tant-que-admin";
import { OuvrirRecherche } from "@/components/eleve/recherche/ouvrir-recherche";
import { EtatVide } from "@/components/etat-vide";
import { ActionsLecon, PiedActions } from "@/components/lecon/actions-lecon";
import { FinDeModule } from "@/components/lecon/fin-de-module";
import { SceneLecon } from "@/components/lecon/affiche-lecon";
import { AtelierLecon, CarteLivrable, ConsigneAtelier, RetoursAtelier } from "@/components/lecon/atelier";
import { Checklist } from "@/components/lecon/checklist";
import {
  BARRE_BANDE,
  CENTRE_BARRE,
  COLONNE_PROGRAMME,
  FOND_BANDE,
  GRILLE_AVEC_COTE,
  GRILLE_COMPACTE,
  GRILLE_LECON,
  MARGES_BANDE,
  MARGES_CLAIRE,
  MARGES_TITRE,
  PAGE_LECON,
  PROGRAMME_COLLE,
  REPERE_AFFICHE,
  TITRE_SOUS_LECTEUR,
  TITRE_SUR_IMAGE,
} from "@/components/lecon/gabarit";
import { Commentaires } from "@/components/lecon/commentaires";
import { ContenuMarkdown } from "@/components/lecon/contenu-markdown";
import { Jalon, NoeudJalon } from "@/components/lecon/jalon";
import { LecteurVideo } from "@/components/lecon/lecteur-video";
import { MenuLecon } from "@/components/lecon/menu-lecon";
import { Notes } from "@/components/lecon/notes";
import { OngletsLecon, type OngletLecon } from "@/components/lecon/onglets-lecon";
import { RaccourcisLecon } from "@/components/lecon/raccourcis-lecon";
import { AvecRaccourci } from "@/components/raccourcis/avec-raccourci";
import { TOUCHES_LECON } from "@/lib/raccourcis-navigation";
import { ProgrammeLecon, TiroirProgramme } from "@/components/lecon/programme-lecon";
import { Quiz } from "@/components/lecon/quiz";
import { Ressources } from "@/components/lecon/ressources";
import { SuiviLecons } from "@/components/lecon/suivi-lecons";
import { SuiviTemps } from "@/components/lecon/suivi-temps";
import { ICONE_TYPE, LIBELLE_TYPE } from "@/components/lecon/types-lecon";
import { EcranPreparation } from "@/components/lecteur/ecran-preparation";
import { ListeChapitres } from "@/components/lecteur/liste-chapitres";
import { buttonVariants } from "@/components/ui/button";
import { atelierDeLecon, depotDeLEleve } from "@/lib/atelier";
import { checklistDeLecon, cochesDeLEleve } from "@/lib/checklist";
import { commentairesDeLecon, personnesMentionnables } from "@/lib/commentaires";
import { formaterMinutes } from "@/lib/duree";
import { accesTermine, dateLongue, leconDetail, peutSuivreLecon, type FormationDetail } from "@/lib/formation";
import { libelleModule, moduleTermine, nomModule } from "@/lib/lecon-noms";
import { compteeDansLaFormation } from "@/lib/lecons-comptees";
import { competencesDesJalons, enchainementAuto, PARAMETRE_TEMPS, tempsDemande } from "@/lib/lecon-suite";
import { notesDeLecon } from "@/lib/notes";
import { marquerTerminee } from "@/lib/progression";
import { meilleurScore, questionsPubliques, quizDeLecon, versionQuiz } from "@/lib/quiz";
import { ressourcesDeLecon } from "@/lib/ressources";
import { fonctionActive } from "@/lib/fonctions";
import { exigerUtilisateur } from "@/lib/session";
import { FINE, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { chapitresDe } from "@/lib/validations/chapitres";
import { competencesDe } from "@/lib/validations/jalon";
import { noterVisite } from "@/lib/visites";

export async function generateMetadata({ params }: PageProps<"/formations/[slug]/[lecon]">): Promise<Metadata> {
  const { slug, lecon } = await params;
  const utilisateur = await exigerUtilisateur();
  const detail = await leconDetail(utilisateur, slug, lecon);
  return { title: detail?.lecon.titre ?? "Leçon" };
}

type Detail = NonNullable<Awaited<ReturnType<typeof leconDetail>>>;

// Où se trouve la leçon dans la formation : « Leçon 12 sur 94 », au centre de la barre fine. Les jalons et les leçons
// d'un module optionnel (bonus) ne se comptent pas (comme dans le compte du programme) : la barre n'y dit rien.
function situer(formation: FormationDetail, leconId: string): Place {
  const comptees = formation.modules.flatMap((m) => m.lecons.filter(compteeDansLaFormation));
  const rang = comptees.findIndex((l) => l.id === leconId) + 1;
  return rang ? { rang, sur: comptees.length } : null;
}

type Place = { rang: number; sur: number } | null;

// Jalons du programme : leurs compétences s'affichent au bas du programme et dans la célébration de fin de module.
const jalonsDu = (formation: FormationDetail) => formation.modules.flatMap((m) => m.lecons.filter((l) => l.type === "JALON").map((l) => l.id));

export default async function PageLecon({ params, searchParams }: PageProps<"/formations/[slug]/[lecon]">) {
  const [{ slug, lecon: slugLecon }, recherche] = await Promise.all([params, searchParams]);
  const utilisateur = await exigerUtilisateur();
  const detail = await leconDetail(utilisateur, slug, slugLecon);
  if (!detail) {
    // Un ancien favori d'une formation dont l'accès a pris fin : la page de la formation le dit (en-tête éteint,
    // progression conservée, contact), plutôt que « Page introuvable » (A-22, E-51).
    if (await accesTermine(utilisateur, slug)) redirect(`/formations/${slug}`);
    notFound();
  }
  const { formation, lecon, precedente, suivante } = detail;
  const moduleLecon = formation.modules.find((m) => m.id === lecon.moduleId);
  const place = situer(formation, lecon.id);
  if (lecon.fermeJusquau || lecon.bloqueePar) {
    const competences = await competencesDesJalons(jalonsDu(formation));
    return <LeconFermee formation={formation} lecon={lecon} place={place} competences={competences} />;
  }

  const jalon = lecon.type === "JALON";
  const [quiz, checklist, commentaires, personnes, notes, atelier, depot, meilleur, competences, enchainement] = await Promise.all([
    lecon.type === "QUIZ" ? quizDeLecon(lecon.id) : null,
    lecon.type === "CHECKLIST" ? checklistDeLecon(lecon.id) : null,
    // Le jalon n'est pas une leçon : il n'a pas de fil de questions.
    jalon ? [] : commentairesDeLecon(lecon.id, utilisateur),
    jalon ? [] : personnesMentionnables(lecon.id),
    lecon.type === "VIDEO" ? notesDeLecon(utilisateur.id, lecon.id) : [],
    lecon.type === "ATELIER" ? atelierDeLecon(lecon.id) : null,
    lecon.type === "ATELIER" ? depotDeLEleve(utilisateur.id, lecon.id) : null,
    lecon.type === "QUIZ" && lecon.terminee ? meilleurScore(utilisateur.id, lecon.id) : null,
    competencesDesJalons(jalonsDu(formation)),
    lecon.type === "VIDEO" ? enchainementAuto(utilisateur.id) : false,
  ]);
  const coches = checklist ? await cochesDeLEleve(utilisateur.id, lecon.id) : [];
  // Un dépôt d'atelier valide la leçon ; si la validation avait échoué au dépôt, elle est refaite ici.
  if (depot && !lecon.terminee) {
    const moduleId = (await peutSuivreLecon(utilisateur, lecon.id))?.moduleId;
    if (moduleId) after(() => marquerTerminee(utilisateur.id, { id: lecon.id, moduleId }).catch((e) => console.error("[ateliers] leçon non validée", e)));
  }
  // Présence du jour pour les statistiques, enregistrée après la réponse ; l'administration ne compte pas.
  if (utilisateur.role === "ELEVE")
    after(() => noterVisite(utilisateur.id, formation.id).catch((erreur) => console.error("[visites] présence non notée", erreur)));

  // Leçons dans l'ordre : une suivante qui n'attend que celle-ci garde son lien, actif dès que celle-ci est faite
  // (ActionsLecon) ; bloquée par une autre leçon, elle le dit (suivanteBloqueePar).
  const apresCelleCi = Boolean(suivante?.bloqueePar && suivante.bloqueePar.id === lecon.id && !suivante.fermeJusquau);
  const lienSuivante = suivante && (!suivante.verrouillee || apresCelleCi) ? `/formations/${formation.slug}/${suivante.slug}` : null;
  const suivanteBloqueePar =
    suivante?.bloqueePar && !apresCelleCi && !suivante.fermeJusquau
      ? { titre: typographie(suivante.bloqueePar.titre), href: `/formations/${formation.slug}/${suivante.bloqueePar.slug}` }
      : null;
  const lienPrecedente = precedente ? `/formations/${formation.slug}/${precedente.slug}` : null;
  const video = lecon.type === "VIDEO";
  const videoPrete = video && Boolean(lecon.videoCle || lecon.vimeoId);
  // Se marque à la main : vidéo prête, texte, et les types pratiques dont le contenu n'est pas encore écrit
  // (le serveur refuse les autres : un quiz se valide par son score, un jalon seul…).
  const terminable = lecon.type === "TEXTE" || videoPrete || (!jalon && !video && !quiz && !checklist && !atelier);
  const chapitres = video ? chapitresDe(lecon.donnees) : [];
  const ressources = ressourcesDeLecon(lecon.id, lecon.contenuMd);
  const titre = typographie(lecon.titre);
  // Qualiopi : temps passé sur la leçon, compté pour un élève inscrit à une session (components/lecon/suivi-temps.tsx)
  // (Qualiopi coupé dans les réglages, Fonctions : rien n'est envoyé)
  const suiviTemps = utilisateur.role === "ELEVE" && (await fonctionActive("qualiopi")) ? <SuiviTemps leconId={lecon.id} /> : null;
  const auFil = moduleLecon?.lecons.find((l) => l.id === lecon.id);

  const suivanteOuvreLe = suivante?.verrouillee && suivante.fermeJusquau ? dateLongue(suivante.fermeJusquau) : null;
  const lienProgramme = suivante ? null : `/formations/${formation.slug}`;
  const proprietesActions = {
    leconId: lecon.id,
    terminee: lecon.terminee,
    terminable,
    lienSuivante,
    apresCelleCi,
    suivanteBloqueePar,
    suivanteOuvreLe,
    lienProgramme,
  };

  const blocRessources = ressources.length ? (
    <Annexe titre="Ressources">
      <Ressources leconId={lecon.id} ressources={ressources} />
    </Annexe>
  ) : null;
  const blocQuestions = (
    <Commentaires leconId={lecon.id} initiaux={commentaires} personnes={personnes} moi={{ id: utilisateur.id, nom: utilisateur.nom }} video={videoPrete} />
  );

  // ——— Leçon vidéo : le lecteur (ou l'écran « vidéo en préparation ») sur la scène ; dessous, le titre et les actions,
  // puis les onglets ; le programme dans la colonne de droite, à côté du lecteur puis collé pendant la lecture.
  if (video) {
    // `?t=12` (résultat de recherche sur un chapitre) : la vidéo part de là, avant la reprise enregistrée. Le lecteur
    // est recréé quand l'instant demandé change (autre résultat dans la même leçon).
    const depart = tempsDemande(recherche[PARAMETRE_TEMPS], lecon.dureeSecondes);
    const scene = videoPrete ? (
      <LecteurVideo
        key={depart ?? "reprise"}
        leconId={lecon.id}
        departDemande={depart}
        positionInitiale={lecon.positionSecondes}
        dureeSecondes={lecon.dureeSecondes}
        dejaTerminee={lecon.terminee}
        titre={titre}
        vignette={lecon.vimeoId ? `/api/video/${lecon.id}/vignette` : null}
        chapitres={chapitres}
        notesInitiales={notes}
        suivante={
          suivante && !suivanteBloqueePar
            ? {
                titre: typographie(suivante.titre),
                href: `/formations/${formation.slug}/${suivante.slug}`,
                ouvreLe: suivanteOuvreLe,
                duree: formaterMinutes(suivante.dureeSecondes ?? suivante.dureeEstimee ?? null),
                type: suivante.type,
              }
            : null
        }
        programme={`/formations/${formation.slug}`}
        enchainement={enchainement}
        className={CADRE_SCENE}
      />
    ) : (
      <EcranPreparation titre={titre} className={CADRE_SCENE} classeTitre={TITRE_SUR_IMAGE} />
    );

    let corps: ReactNode;
    let annexes: ReactNode = null;
    if (videoPrete) {
      // Les onglets suivent tout de suite la ligne du titre : une longue description (leçons importées de Circle) ne
      // les repousse plus sous le premier écran. Description d'abord, ouverte (elle porte les fichiers joints), puis
      // Questions (avec leur nombre), Notes et Chapitres. Pas d'onglet Ressources : les fichiers sont liés dans la
      // description.
      const onglets: OngletLecon[] = [];
      if (lecon.contenuMd?.trim())
        onglets.push({ valeur: "description", libelle: "Description", contenu: <ContenuMarkdown source={lecon.contenuMd} />, garderMonte: true });
      onglets.push({ valeur: "commentaires", libelle: "Questions", compte: commentaires.length, contenu: blocQuestions, garderMonte: true });
      onglets.push({ valeur: "notes", libelle: "Notes", contenu: <Notes leconId={lecon.id} initiales={notes} />, garderMonte: true });
      if (chapitres.length)
        onglets.push({ valeur: "chapitres", libelle: "Chapitres", contenu: <ListeChapitres chapitres={chapitres} duree={lecon.dureeSecondes} /> });
      corps = <OngletsLecon onglets={onglets} actions={<ActionsLecon {...proprietesActions} compact />} />;
    } else {
      corps = (
        <div className="grid max-w-lecon min-w-0 grid-cols-1 gap-5">
          <p className="text-ink-2">La vidéo de cette leçon arrive bientôt.</p>
          {lecon.contenuMd ? <ContenuMarkdown source={lecon.contenuMd} /> : null}
        </div>
      );
      annexes = (
        <>
          {blocRessources}
          <Annexe titre="Questions">{blocQuestions}</Annexe>
        </>
      );
    }

    return (
      <SuiviLecons modules={formation.modules} competences={competences}>
        {suiviTemps}
        <Cadre
          formation={formation}
          leconActive={lecon.slug}
          place={place}
          scene={scene}
          video
          annexes={annexes}
          navigation={{ suivante: lienSuivante, precedente: lienPrecedente }}
        >
          {videoPrete ? (
            <h1 className={cn("titre-page titres-denses min-w-0 text-balance", TITRE_SOUS_LECTEUR)}>{titre}</h1>
          ) : (
            <EnteteLecon titre={titre}>
              <ActionsLecon {...proprietesActions} compact />
            </EnteteLecon>
          )}
          {corps}
        </Cadre>
      </SuiviLecons>
    );
  }

  // ——— Leçon sans vidéo. Texte, quiz, check-list et atelier s'ouvrent sur un titre de page (h1) suivi de leur type et
  // de leur durée, sans scène au-dessus (2026-12-05 ; avant, une scène vide de 196 px portait le titre). Un jalon à
  // venir garde sa scène ; atteint, la couverture du module accompli suffit, une seule par écran. Dessous, le contenu et, à son pied, les actions ; dès 1 000 px, le
  // programme dans la colonne de droite (et, pour un atelier, la carte du livrable à côté du contenu dès 1 280 px).
  const jalonAtteint = jalon && Boolean(moduleLecon?.termine || lecon.terminee);
  // La durée du programme (la même que dans le fil, A-26, E-18).
  const duree = jalon ? null : formaterMinutes(auFil?.dureeEstimee ?? null);
  const scene = jalon && !jalonAtteint ? <SceneLecon titre={titre} repere={<NoeudJalon />} className={CADRE_SCENE} /> : null;
  const entete = scene ? null : <TitreLecon titre={titre} type={lecon.type} duree={duree} />;

  let contenu: ReactNode;
  // Un seul jeu d'actions, au pied du contenu (texte, check-list, quiz). `suiteActions` : « Leçon suivante » toujours en
  // principal (texte), ou une fois la leçon validée par son contenu (quiz, check-list). Le jalon et l'atelier portent leur
  // propre suite (« Module suivant », carte du livrable).
  let suiteActions: "principale" | "si-terminee" | null = null;
  let cote: ReactNode = null;
  if (jalon && moduleLecon) {
    const ordre = formation.modules.indexOf(moduleLecon);
    const prochainModule = formation.modules.slice(ordre + 1).find((m) => m.lecons.length);
    contenu = (
      <>
        {lecon.contenuMd ? <ContenuMarkdown source={lecon.contenuMd} /> : null}
        <Jalon
          slugFormation={formation.slug}
          nomModule={nomModule(moduleLecon, moduleLecon.numero)}
          titreTermine={moduleTermine(nomModule(moduleLecon, moduleLecon.numero))}
          atteint={jalonAtteint}
          competences={competencesDe(lecon.donnees)}
          faites={moduleLecon.faites}
          comptees={moduleLecon.comptees}
          formation={{ terminees: formation.terminees, total: formation.totalLecons }}
          restantes={moduleLecon.lecons.filter((l) => l.type !== "JALON" && l.etat !== "terminee")}
          moduleSuivant={
            prochainModule
              ? {
                  slug: prochainModule.lecons[0]!.slug,
                  nom: libelleModule(prochainModule, prochainModule.numero),
                  ouvreLe: prochainModule.ouvreLeLong,
                }
              : null
          }
        />
      </>
    );
  } else if (quiz) {
    suiteActions = "si-terminee";
    contenu = (
      <>
        {lecon.contenuMd ? <ContenuMarkdown source={lecon.contenuMd} /> : null}
        <Quiz
          leconId={lecon.id}
          version={versionQuiz(quiz)}
          questions={questionsPubliques(quiz)}
          dejaReussi={lecon.terminee}
          meilleur={meilleur}
          precedente={lienPrecedente}
        />
      </>
    );
  } else if (checklist) {
    suiteActions = "si-terminee";
    contenu = (
      <>
        {lecon.contenuMd ? <ContenuMarkdown source={lecon.contenuMd} /> : null}
        <Checklist leconId={lecon.id} elements={checklist.elements} cochesInitiales={coches} validee={lecon.terminee} />
      </>
    );
  } else if (atelier) {
    // « Leçon suivante » vient après le dépôt, dans la carte du livrable, pas au-dessus de la consigne. Le retour de
    // l'équipe et le corrigé type suivent la consigne dans le contenu : au téléphone, ils passent avant la carte (et son
    // « Leçon suivante ») au lieu de venir après (2026-11-13).
    // Tout ce qui est passé à un composant client part dans la page : la correction type n'est envoyée qu'après un dépôt.
    const correction = depot ? atelier.correctionMd.trim() : "";
    contenu = (
      <>
        {lecon.contenuMd ? <ContenuMarkdown source={lecon.contenuMd} /> : null}
        <ConsigneAtelier atelier={{ objectif: atelier.objectif, etapes: atelier.etapes, verifications: atelier.verifications }} />
        <RetoursAtelier
          correction={correction ? <ContenuMarkdown source={correction} encart /> : null}
          // Un corrigé qui s'ouvre sur son propre intertitre (« Ce qu'il fallait faire ») le garde seul à l'écran.
          correctionTitree={/^#{1,6}\s/.test(correction)}
        />
      </>
    );
    cote = (
      <CarteLivrable
        livrable={atelier.livrable || null}
        suite={{ lienSuivante, suivanteOuvreLe, lienProgramme }}
        terminee={lecon.terminee}
        programme={`/formations/${formation.slug}`}
      />
    );
  } else if (lecon.contenuMd) {
    suiteActions = "principale";
    contenu = <ContenuMarkdown source={lecon.contenuMd} />;
  } else {
    // Leçon publiée sans contenu (vidée depuis) : on propose la suite plutôt que de la valider.
    suiteActions = "principale";
    contenu = (
      <EtatVide Icone={Hourglass} titre="Leçon en préparation" alignement="gauche" className="py-2">
        Son contenu arrive bientôt
      </EtatVide>
    );
  }

  const page = (
    <SuiviLecons modules={formation.modules} competences={competences}>
      {suiviTemps}
      <Cadre
        formation={formation}
        leconActive={lecon.slug}
        place={place}
        scene={scene}
        cote={cote}
        navigation={{ suivante: lienSuivante, precedente: lienPrecedente }}
        annexes={
          blocRessources || !jalon ? (
            <>
              {blocRessources}
              {jalon ? null : <Annexe titre="Questions">{blocQuestions}</Annexe>}
            </>
          ) : null
        }
      >
        {entete}
        <div className="grid min-w-0 grid-cols-1 content-start gap-5">
          {contenu}
          {suiteActions ? (
            <PiedActions>
              {/* Les actions, ou la célébration quand cette leçon achève son module (FinDeModule) */}
              <FinDeModule actions={proprietesActions} suivante={suiteActions} programme={`/formations/${formation.slug}`} />
            </PiedActions>
          ) : null}
        </div>
      </Cadre>
    </SuiviLecons>
  );
  return atelier ? (
    <AtelierLecon leconId={lecon.id} depot={depot}>
      {page}
    </AtelierLecon>
  ) : (
    page
  );
}

// Cadre de la scène dans la bande : coins de 18 px.
const CADRE_SCENE = "overflow-hidden rounded-panneau";

// Page de leçon : à gauche, la barre fine puis, s'il y en a une, la scène (lecteur, jalon, leçon fermée) sur sa bande, et
// la partie claire ; à droite dès 1 000 px, le programme en colonne fixe sur toute la hauteur (fond de la page, filet à
// gauche, sans ombre), qui reste à l'écran pendant que la leçon défile (2026-12-05 ; avant, un panneau flottant).
// Ordre du document = ordre de lecture et de tabulation : contenu, carte du livrable (`cote`), `annexes` (ressources,
// questions), puis le programme. Sous 1 000 px, une seule colonne dans cet ordre, et un bouton de la barre ouvre le
// programme en tiroir. `<main>` contient tout : les onglets cherchent la vidéo de la page en remontant jusqu'à lui
// (lecteurDeLaPage).
function Cadre({
  formation,
  leconActive,
  place,
  scene = null,
  video = false,
  cote = null,
  annexes = null,
  navigation = null,
  children,
}: {
  formation: FormationDetail;
  leconActive: string;
  place: Place;
  scene?: ReactNode;
  video?: boolean;
  cote?: ReactNode;
  annexes?: ReactNode;
  // Leçons voisines ouvertes, pour Maj+N et Maj+P
  navigation?: { suivante: string | null; precedente: string | null } | null;
  children: ReactNode;
}) {
  const programme = { slugFormation: formation.slug, titreFormation: formation.titre, leconActive };
  // À côté d'une vidéo, le contenu prend la place libre (le lecteur grandit) ; sans vidéo, il a la mesure de la leçon,
  // centré dans la place libre.
  const grille = video ? GRILLE_LECON : GRILLE_COMPACTE;
  // Cible de « Aller au contenu » : la scène quand il y en a une, sinon la partie claire (le titre de la page).
  const cible = { id: "contenu", tabIndex: -1 } as const;
  return (
    // `text-pretty` : au téléphone, plus de mot seul en fin de paragraphe ou de liste (2026-11-13) ; les titres gardent
    // leur `text-balance`.
    <main className={cn("group/page-lecon grid grid-cols-1 content-start text-pretty", PAGE_LECON)}>
      <RaccourcisLecon formation={`/formations/${formation.slug}`} suivante={navigation?.suivante ?? null} precedente={navigation?.precedente ?? null} />
      <div className="min-w-0">
        <div className={cn(scene && FOND_BANDE, "text-ink")}>
          <BarreLecon formation={formation} place={place} programme={programme} surBande={Boolean(scene)} />
          {scene ? (
            <div {...cible} className={cn(grille, MARGES_BANDE, "outline-none")}>
              <div className="min-w-0">{scene}</div>
            </div>
          ) : null}
        </div>
        <div {...(scene ? {} : cible)} className={cn(grille, scene ? MARGES_CLAIRE : MARGES_TITRE, "gap-y-6 outline-none", cote && GRILLE_AVEC_COTE)}>
          <div className="grid min-w-0 grid-cols-1 content-start gap-6 @min-[1280px]/lecon:col-start-1">{children}</div>
          {/* Carte du livrable : sous le contenu, puis à sa droite dès 1 280 px, où elle reste à l'écran. */}
          {cote ? (
            <div className="min-w-0 @min-[1280px]/lecon:sticky @min-[1280px]/lecon:top-4 @min-[1280px]/lecon:col-start-2 @min-[1280px]/lecon:row-span-2 @min-[1280px]/lecon:row-start-1 @min-[1280px]/lecon:self-start">
              {cote}
            </div>
          ) : null}
          {annexes ? <div className="grid min-w-0 grid-cols-1 content-start gap-6 @min-[1280px]/lecon:col-start-1">{annexes}</div> : null}
        </div>
      </div>
      <aside aria-label="Programme" className={COLONNE_PROGRAMME}>
        <div className={PROGRAMME_COLLE}>
          <ProgrammeLecon {...programme} enColonne className="min-h-0 flex-1" />
        </div>
      </aside>
    </main>
  );
}

// Barre fine de la leçon : à gauche, le menu (la barre de l'espace élève en tiroir, avec le compte) et le retour à la
// formation ; au centre, la place de la leçon (« Leçon 12 sur 94 », dès 640 px) ; à droite, la recherche (⌘K) et, sous
// 1 000 px, le bouton « Programme ». Plus de logo ni de nom de module (2026-12-05) : le logo est dans le tiroir du menu,
// le module dans le programme. `surBande` : posée sur la bande de la scène ; sinon sur la page, avec son filet.
function BarreLecon({
  formation,
  place,
  programme,
  surBande,
}: {
  formation: FormationDetail;
  place: Place;
  programme: { slugFormation: string; titreFormation: string; leconActive: string };
  surBande: boolean;
}) {
  const titre = typographie(formation.titre);
  return (
    <header className={cn("border-b", surBande ? "border-canvas-line" : "border-line")}>
      <div className={BARRE_BANDE}>
        <div className="flex min-w-0 items-center gap-1">
          <MenuLecon />
          <AvecRaccourci libelle="Revenir au programme" touches={TOUCHES_LECON.formation} side="bottom" align="start">
            <Link
              href={`/formations/${formation.slug}`}
              aria-label={`Revenir à la formation ${titre}`}
              className="relative inline-flex h-10 cible-tactile min-w-0 shrink items-center gap-2 rounded-full px-2 text-[0.9375rem] text-ink-2 transition-colors hover:text-ink"
            >
              <ArrowLeft className="size-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span className="truncate">{titre}</span>
            </Link>
          </AvecRaccourci>
        </div>
        {place ? (
          <p className={cn("texte-meta whitespace-nowrap text-ink-3 tabular-nums", CENTRE_BARRE)}>
            Leçon {place.rang} sur {place.sur}
          </p>
        ) : (
          <span className={CENTRE_BARRE} />
        )}
        <div className="flex shrink-0 items-center justify-end gap-3">
          <VoirEnTantQueAdmin apparence="icone" />
          <OuvrirRecherche apparence="icone" />
          <div className="@min-[1000px]/lecon:hidden">
            <TiroirProgramme {...programme} />
          </div>
        </div>
      </div>
    </header>
  );
}

// Titre d'une leçon sans scène (texte, quiz, check-list, atelier) : le titre de la page, puis une ligne discrète qui dit
// son type et sa durée (« Texte · 4 min »). Rien au-dessus du titre. Un titre long (leçons importées) passe en titres
// denses et se coupe plutôt que de déborder.
function TitreLecon({ titre, type, duree }: { titre: string; type: Detail["lecon"]["type"]; duree: string | null }) {
  const Icone = ICONE_TYPE[type];
  return (
    <header className="grid min-w-0 gap-2.5">
      <h1 lang="fr" className={cn("titre-page text-balance hyphens-auto [overflow-wrap:anywhere]", titre.length > 48 && "titres-denses")}>
        {titre}
      </h1>
      {/* « Jalon : … » se nomme déjà dans son titre */}
      <p className={cn("texte-meta flex items-center gap-1.5 text-ink-3", titre.startsWith(LIBELLE_TYPE[type]) && !duree && "sr-only")}>
        <Icone className="size-4 shrink-0" aria-hidden="true" />
        <span>
          {LIBELLE_TYPE[type]}
          {duree ? (
            <>
              {" · "}
              <span className="tabular-nums">{duree}</span>
            </>
          ) : null}
        </span>
      </p>
    </header>
  );
}

// En-tête d'une leçon vidéo dont la vidéo est en préparation : le titre (sous 700 px de page seulement : au-delà, il
// est sur l'image, comme pour une vidéo prête) et, à côté, les actions compactes. Vidéo prête
// (2026-11-13) : le titre est sur l'image dès 700 px de page (sous le lecteur en dessous, pour les lecteurs d'écran
// au-dessus) et les actions au bout de la ligne des onglets. Pas de « Précédente » : le programme et Maj+P y mènent.
function EnteteLecon({ titre, children }: { titre: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <h1 className={cn("titre-page titres-denses min-w-0 text-balance", TITRE_SOUS_LECTEUR)}>{titre}</h1>
      {children}
    </div>
  );
}

// Ressources et questions d'une leçon sans onglets (texte, quiz, atelier, check-list), sous le contenu, à sa mesure.
function Annexe({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section aria-label={titre} className="grid max-w-lecon min-w-0 grid-cols-1 gap-4 border-t border-line pt-6">
      <h2 className="titre-section">{titre}</h2>
      {children}
    </section>
  );
}

// Module à ouverture différée pas encore ouvert (B-44), ou leçon dont une précédente reste à terminer (leçons dans
// l'ordre) : la scène porte le titre et le cadenas, la raison est dite une fois, dessous ; rien du contenu n'est chargé ; « Reprendre » mène à la leçon ouverte à suivre, le programme s'ouvre
// sur ce module.
function LeconFermee({
  formation,
  lecon,
  place,
  competences,
}: {
  formation: FormationDetail;
  lecon: Detail["lecon"];
  place: Place;
  competences: Record<string, string[]>;
}) {
  const ouvreLe = lecon.fermeJusquau ? dateLongue(lecon.fermeJusquau) : "";
  // Leçons dans l'ordre : la leçon à terminer d'abord, plutôt que « Reprendre » (c'est la même, le plus souvent)
  const avant = lecon.fermeJusquau ? null : lecon.bloqueePar;
  const aSuivre = avant ?? formation.prochaine;
  return (
    <SuiviLecons modules={formation.modules} competences={competences}>
      <Cadre
        formation={formation}
        leconActive={lecon.slug}
        place={place}
        scene={
          <SceneLecon
            titre={typographie(lecon.titre)}
            repere={
              <span className={cn(REPERE_AFFICHE, "grid place-items-center rounded-full border-2 border-dashed border-on-canvas/30 text-on-canvas-2")}>
                <Lock strokeWidth={1.75} />
              </span>
            }
            className={CADRE_SCENE}
          />
        }
      >
        <div className="grid max-w-lecon min-w-0 grid-cols-1 gap-5">
          <p className="text-ink-2">
            {avant ? (
              <>
                Cette leçon s’ouvre quand vous aurez terminé «{FINE}
                {typographie(avant.titre)}
                {FINE}».
              </>
            ) : (
              <>Ce module s’ouvre le {ouvreLe}.</>
            )}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {aSuivre ? (
              <Link href={`/formations/${formation.slug}/${aSuivre.slug}`} className={buttonVariants({ size: "lg", className: "max-w-full" })}>
                <Play className="fill-current" strokeWidth={1.75} aria-hidden="true" />
                <span className="truncate">
                  {avant ? (
                    "Y aller"
                  ) : (
                    <>
                      Reprendre{FINE}: {typographie(aSuivre.titre)}
                    </>
                  )}
                </span>
              </Link>
            ) : null}
            <Link href={`/formations/${formation.slug}`} className={buttonVariants({ variant: "outline", size: "lg" })}>
              Revenir au programme
            </Link>
          </div>
        </div>
      </Cadre>
    </SuiviLecons>
  );
}
