import { ArrowDown, FileText, Hourglass, Lock, RotateCcw } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { ActionAccesTermine } from "@/components/eleve/action-acces-termine";
import { CarteOffre } from "@/components/eleve/boutique/carte-offre";
import { RetourAchatEncart } from "@/components/eleve/boutique/retour-achat";
import { RepriseProgramme } from "@/components/eleve/carte-reprendre";
import { CarteCeQuiReste } from "@/components/eleve/ce-qui-reste";
import { EnteteFormation, PanneauEntete } from "@/components/eleve/entete-formation";
import { etatDeLAcces, texteTerminee } from "@/components/eleve/etat-acces";
import { dateLongue, metaFormation } from "@/components/eleve/format";
import { Etat } from "@/components/etat";
import { EtatVide } from "@/components/etat-vide";
import { ProgrammeFormation } from "@/components/eleve/programme-formation";
import { CarteSession } from "@/components/qualiopi/carte-session";
import { buttonVariants } from "@/components/ui/button";
import { cardVariants } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { type FormationIncluse, type OffreBoutique, offresDeLaFormation } from "@/lib/boutique";
import {
  ceQuiReste,
  enteteDeFormation,
  type FormationEleve,
  formationAccesTermine,
  programmeEnLecture,
  repriseDeLaFormation,
  tempsRestant,
} from "@/lib/catalogue";
import { formaterMinutes } from "@/lib/duree";
import { formationDetail, type ModuleDuFil } from "@/lib/formation";
import { parcoursDeLaFormation } from "@/lib/qualiopi/parcours";
import { exigerUtilisateur } from "@/lib/session";
import { cn } from "@/lib/utils";

// Une adresse qui ne mène à rien (ni accès, ni accès terminé, ni offre) nomme l'onglet « Page introuvable », comme la
// page qui s'affiche (la page appelle notFound()).
export async function generateMetadata({ params }: PageProps<"/formations/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const utilisateur = await exigerUtilisateur();
  const formation =
    (await formationDetail(utilisateur, slug)) ??
    (await formationAccesTermine(utilisateur.id, slug)) ??
    (await offresDeLaFormation(utilisateur.id, slug).catch(() => null))?.formation;
  return { title: formation?.titre ?? "Page introuvable" };
}

// Page d'une formation (planche C, même langage que l'accueil) : l'en-tête est la couverture sur la scène, avec la
// reprise précise à droite ; le programme suit, en clair.
// Sans accès, la page propose les offres publiées dont un tag ouvre la formation (lib/boutique.ts) : une seule, sa
// vitrine directement ; plusieurs, leurs cartes. Aucune : introuvable, comme avant ; offres illisibles : l'erreur remonte
// (page d'erreur), jamais « introuvable » pour une formation peut-être en vente. Accès terminé : la page le dit, et
// propose de rouvrir l'accès par une offre ouverte s'il y en a.
export default async function PageFormation({ params, searchParams }: PageProps<"/formations/[slug]">) {
  const [{ slug }, { achat }] = await Promise.all([params, searchParams]);
  const utilisateur = await exigerUtilisateur();
  // Accès, ouverture des modules et reprise dépendent de l'heure de la requête.
  await connection();
  const [formation, entete] = await Promise.all([formationDetail(utilisateur, slug), enteteDeFormation(utilisateur.id, slug)]);
  if (!formation) {
    const [terminee, lecture] = await Promise.all([
      formationAccesTermine(utilisateur.id, slug),
      offresDeLaFormation(utilisateur.id, slug).then(
        (offres) => ({ offres }),
        (erreur: unknown) => ({ erreur }),
      ),
    ]);
    // Un ancien lien vers une formation dont l'accès a pris fin : on le dit, au lieu d'une page introuvable. Le catalogue
    // ne doit pas empêcher de l'annoncer : en cas d'échec, la page s'en passe (pas de « Rouvrir l'accès »).
    if (terminee) {
      if ("erreur" in lecture) console.error("[formation] offres non lues", lecture.erreur);
      const offres = "offres" in lecture ? lecture.offres : null;
      // Le programme se relit même si le catalogue a échoué ; s'il échoue, lui, la page reste celle de l'accès terminé.
      const programme = await programmeEnLecture(utilisateur.id, slug).catch((erreur: unknown) => {
        console.error("[formation] programme en lecture non lu", erreur);
        return null;
      });
      return (
        <AccesTermine
          formation={terminee}
          programme={programme}
          offres={offres?.aProposer.filter((o) => o.ventes.ouvertes && o.formules.length) ?? []}
          achat={achat}
        />
      );
    }
    if ("erreur" in lecture) throw lecture.erreur;
    const { offres } = lecture;
    // Les offres aux inscriptions terminées ne servent que s'il n'y a rien d'autre : la vitrine dit alors qu'elles sont closes.
    const proposees = offres?.aProposer.length ? offres.aProposer : (offres?.terminees ?? []);
    if (!offres || !proposees.length) notFound();
    if (proposees.length === 1) redirect(`/offres/${proposees[0].slug}`);
    return <FormationEnOffres formation={offres.formation} offres={proposees} achat={achat} />;
  }

  const [reprise, reste, session] = await Promise.all([
    repriseDeLaFormation(formation),
    // « Ce qui reste » complète la page : en cas d'échec, la page s'en passe (la reprise et le programme suffisent).
    ceQuiReste(utilisateur, formation).catch((erreur) => {
      console.error("[formation] ce qui reste non lu", erreur);
      return null;
    }),
    // Qualiopi : la session où l'élève est inscrit et la prochaine étape de son parcours ; la page s'en passe si besoin.
    parcoursDeLaFormation(utilisateur.id, formation.id).catch((erreur: unknown) => {
      console.error("[formation] session non lue", erreur);
      return null;
    }),
  ]);
  const lecons = formation.modules.flatMap((m) => m.lecons);
  // Des leçons attendent la fin d'une autre (réglage « Parcours » de la formation) : le programme l'explique.
  const dansLOrdre = lecons.some((l) => l.bloqueePar);
  const filtrable = Boolean(reprise && formation.terminees > 0);
  const dureeVideo = lecons.reduce((total, l) => total + (l.type === "VIDEO" ? (l.dureeSecondes ?? 0) : 0), 0);
  const finie = formation.totalLecons > 0 && formation.terminees === formation.totalLecons;
  // Plus rien d'ouvert à faire mais un module encore fermé : on annonce sa date plutôt que « Revoir ».
  const moduleAVenir = reprise ? null : formation.modules.find((m) => m.fermeJusquau && !m.termine);
  const premiere = lecons.find((l) => !l.verrouillee && l.type !== "JALON");
  // L'état de l'accès ne se dit que s'il demande attention (fin proche) : « Accès à vie » n'apprend rien ici.
  const lu = entete?.acces ? etatDeLAcces(entete.acces) : null;
  const etat = lu && lu.ton !== "succes" ? lu : null;

  // « Ce qui reste » ne s'affiche (et ne prend sa colonne) que s'il a quelque chose à dire : livrable ou live.
  const aDire = Boolean(reste && (reste.aRendre.length || reste.enCorrection.length || reste.live));
  // Temps restant de la formation, sur la ligne d'avancée de l'en-tête (« 5 / 7 leçons · reste 3 min »)
  const resteFormation = formaterMinutes(tempsRestant(lecons, { sansBonus: true }));

  // Une seule action (2026-11-13) : le bouton de reprise ; la leçon visée est en évidence dans le programme, juste dessous.
  const aside = !formation.modules.length ? null : reprise ? (
    <RepriseProgramme reprise={reprise} />
  ) : moduleAVenir?.fermeJusquau ? (
    <PanneauEntete titre={`Prochain module le ${dateLongue(moduleAVenir.fermeJusquau)}`} />
  ) : finie ? (
    <PanneauEntete
      titre="Vous avez terminé cette formation"
      action={
        <>
          {/* L'attestation de fin s'édite dans l'onglet Attestations de Mon compte */}
          <Link href="/compte/attestations" className={buttonVariants({ variant: "jaune", size: "lg" })}>
            <FileText data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
            Obtenir mon attestation
          </Link>
          {premiere ? (
            <Link href={`/formations/${formation.slug}/${premiere.slug}`} className={buttonVariants({ variant: "outline", size: "lg" })}>
              <RotateCcw data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
              Revoir la formation
            </Link>
          ) : null}
        </>
      }
    />
  ) : (
    <PanneauEntete titre="Les leçons qui restent ne sont pas encore ouvertes" />
  );

  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-carte px-page py-page">
      <RetourAchatEncart raison={achat} />
      <EnteteFormation
        titre={formation.titre}
        sousTitre={formation.sousTitre}
        // « 94 leçons · 20 h de vidéo » tant que rien n'est fait ; ensuite, la ligne d'avancée dit le compte et le reste.
        meta={formation.terminees ? null : metaFormation(formation.totalLecons, dureeVideo)}
        progression={{ terminees: formation.terminees, total: formation.totalLecons }}
        reste={resteFormation}
        etats={
          finie || etat ? (
            <>
              {finie ? (
                <Etat ton="succes" className="text-on-canvas-2">
                  {texteTerminee(entete?.derniereTermineeLe ?? null)}
                </Etat>
              ) : null}
              {etat ? (
                <Etat ton={etat.ton} className="text-on-canvas-2">
                  {etat.texte}
                </Etat>
              ) : null}
            </>
          ) : null
        }
        aside={aside}
      />

      {session ? <CarteSession parcours={session} /> : null}
      {formation.description ? <p className="max-w-texte text-ink-2">{formation.description}</p> : null}

      {/* Au-delà de 1 000 px de contenu, « Ce qui reste » reste à droite du programme pendant qu'on le parcourt (lignes de
          860 px au plus : l'œil suit la ligne jusqu'au bout). En dessous (téléphone), il vient juste sous l'en-tête, réduit
          à ses lignes : avec 94 leçons, sous le programme, personne ne le verrait. L'ordre du document suit l'ordre lu. */}
      <div className={cn("grid items-start gap-carte", aDire && "@min-[1000px]:grid-cols-[minmax(0,1fr)_320px]")}>
        {reste && aDire ? (
          <CarteCeQuiReste
            reste={reste}
            slugFormation={formation.slug}
            className={cn(
              "@min-[1000px]:sticky @min-[1000px]:top-page @min-[1000px]:col-start-2 @min-[1000px]:row-start-1",
              dansLOrdre ? "@min-[1000px]:mt-[66px]" : "@min-[1000px]:mt-[44px]",
              filtrable && (dansLOrdre ? "@min-[1000px]:mt-[84px]" : "@min-[1000px]:mt-[62px]"),
            )}
          />
        ) : null}
        <section
          aria-labelledby="titre-programme"
          className="programme-formation grid min-w-0 gap-3.5 pt-1 @min-[1000px]:col-start-1 @min-[1000px]:row-start-1"
        >
          <div className="grid gap-1">
            <div className="flex flex-wrap items-center justify-between gap-x-3">
              <h2 id="titre-programme" className="titre-section">
                Programme
              </h2>
              {filtrable ? (
                <Label className="min-h-11 cursor-pointer font-medium text-ink-2">
                  À faire uniquement
                  <Switch defaultChecked aria-controls="modules-formation" />
                </Label>
              ) : null}
            </div>
            {/* Leçons dans l'ordre (revue du 2026-12-04, A1) : la règle se dit une fois, ici ; une leçon éteinte la redit
                au survol, et sa page mène à celle qui la retient. */}
            {dansLOrdre ? <p className="texte-meta text-ink-3">Terminez une leçon pour ouvrir la suivante</p> : null}
          </div>
          <div id="modules-formation" className={cn(cardVariants(), "p-1.5 sm:p-3")}>
            {formation.modules.length ? (
              <ProgrammeFormation
                slugFormation={formation.slug}
                modules={formation.modules}
                leconSuivante={formation.prochaine?.slug}
                enCorrection={new Set(reste?.enCorrection.map((a) => a.slug))}
              />
            ) : (
              <EtatVide Icone={Hourglass} titre="Programme en préparation">
                Aucune leçon publiée pour l’instant
              </EtatVide>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

// Accès terminé (ou retiré) : rassurer d'abord. La couverture éteinte garde la progression (barre et « 3 / 7 · 43 % »),
// l'état est neutre (rouge seulement pour un retrait) ; le panneau dit la date de fin et propose une seule action, la
// même que la carte de l'accueil (components/eleve/action-acces-termine.tsx) ; puis le programme en lecture seule :
// leçons faites cochées, les autres sans lien ni cadenas (la fermeture se dit une fois sous le titre « Programme »,
// 2026-11-13). Le contenu des leçons reste fermé. Plusieurs offres : leurs cartes sous le programme, l'action y mène.
function AccesTermine({
  formation,
  programme,
  offres,
  achat,
}: {
  formation: FormationEleve;
  programme: ModuleDuFil[] | null;
  offres: OffreBoutique[];
  achat: string | string[] | undefined;
}) {
  // « Accès retiré le 31 oct. » (rouge) ou « Accès terminé le … » (neutre), dit une fois, dans l'en-tête.
  const etat = etatDeLAcces(formation.acces);
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-carte px-page py-page">
      <RetourAchatEncart raison={achat} />
      <EnteteFormation
        eteinte
        titre={formation.titre}
        meta={formation.terminees ? null : metaFormation(formation.totalLecons, formation.dureeVideo)}
        progression={{ terminees: formation.terminees, total: formation.totalLecons }}
        etats={
          <>
            <Etat ton={etat.ton} className="text-on-canvas-2">
              {etat.texte}
            </Etat>
            {/* Rassurer seulement s'il y a quelque chose à garder : à 0 leçon faite, la phrase sonnait creux. */}
            {formation.terminees ? <span className="texte-meta text-on-canvas-2">Votre progression est conservée</span> : null}
          </>
        }
        // L'état et la progression conservée sont à gauche : à droite, l'action seule.
        aside={<ActionAccesTermine slugFormation={formation.slug} offres={offres} forme="bouton" />}
      />

      {programme?.length ? (
        <section aria-labelledby="titre-programme" className="grid min-w-0 gap-3.5 pt-1">
          <div className="grid gap-1">
            <h2 id="titre-programme" className="titre-section">
              Programme
            </h2>
            <p className="texte-meta flex items-center gap-1.5 text-ink-3">
              <Lock className="size-3.5 flex-none" strokeWidth={1.75} aria-hidden="true" />
              En lecture seule tant que l’accès est fermé
            </p>
          </div>
          <div className={cn(cardVariants(), "p-3 sm:p-4")}>
            <ProgrammeFormation slugFormation={formation.slug} modules={programme} lectureSeule />
          </div>
        </section>
      ) : null}

      {offres.length > 1 ? <ListeOffres titreId="titre-rouvrir" titre="Les offres qui la rouvrent" offres={offres} /> : null}
    </main>
  );
}

// Les offres qui contiennent une formation, en cartes (même grille que l'accueil).
function ListeOffres({ titreId, titre, offres }: { titreId: string; titre: string; offres: OffreBoutique[] }) {
  return (
    <section aria-labelledby={titreId} className="grid gap-3.5 pt-1">
      <h2 id={titreId} className="titre-section scroll-mt-page">
        {titre}
      </h2>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-4">
        {offres.map((offre) => (
          <CarteOffre key={offre.id} offre={offre} />
        ))}
      </div>
    </section>
  );
}

// Formation que l'élève n'a pas, contenue dans plusieurs offres : sa couverture (contenu fermé), puis les offres.
function FormationEnOffres({ formation, offres, achat }: { formation: FormationIncluse; offres: OffreBoutique[]; achat: string | string[] | undefined }) {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-carte px-page py-page">
      <RetourAchatEncart raison={achat} />
      <EnteteFormation
        titre={formation.titre}
        sousTitre={formation.sousTitre}
        meta={metaFormation(formation.totalLecons, formation.dureeVideo)}
        aside={
          <PanneauEntete
            titre="Pas encore dans vos formations"
            action={
              <a href="#titre-offres" className={buttonVariants({ variant: "jaune" })}>
                Voir les offres
                <ArrowDown data-icon="inline-end" strokeWidth={1.75} aria-hidden="true" />
              </a>
            }
          >
            {`Elle fait partie de ${offres.length} offres`}
          </PanneauEntete>
        }
      />
      <ListeOffres titreId="titre-offres" titre="Les offres qui la contiennent" offres={offres} />
    </main>
  );
}
