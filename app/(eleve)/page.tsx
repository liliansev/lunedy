import { ArrowDown, BookOpen, CalendarDays, ChevronLeft, ChevronRight, CloudOff, Hourglass, Mail, MessageCircleQuestion, RotateCcw } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { BandeLive } from "@/components/eleve/bande-live";
import { CarteOffre } from "@/components/eleve/boutique/carte-offre";
import { LienVitrine } from "@/components/eleve/boutique/lien-vitrine";
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious, CarouselViewport } from "@/components/ui/carousel";
import { RetourAchatEncart } from "@/components/eleve/boutique/retour-achat";
import { CarteAttestationPrete } from "@/components/eleve/carte-attestation-prete";
import { CarteProfil } from "@/components/eleve/carte-profil";
import { CarteReprendre, RepriseSobre } from "@/components/eleve/carte-reprendre";
import { LigneEspace, LigneFormation, LigneLab, LigneNouveaute } from "@/components/eleve/liste-accueil";
import { LigneLien, Liste, TuileIcone } from "@/components/eleve/liste";
import { CarteAFaire } from "@/components/qualiopi/carte-a-faire";
import { EtatVide } from "@/components/etat-vide";
import { Panier } from "@/components/icones";
import { Contact, LienContact } from "@/components/contact";
import { buttonVariants } from "@/components/ui/button";
import { cardVariants } from "@/components/ui/card";
import { EntetePageEleve } from "@/components/eleve/entete-page-eleve";
import { resterSurAccueilEleve } from "@/lib/apercu";
import { type OffreBoutique, offresDuCatalogue } from "@/lib/boutique";
import { aUnAccesActif, formationsDeLEleve, livesDeLAccueil, prochainesEtapes, type ProchaineEtape, repriseDeLEleve } from "@/lib/catalogue";
import { type CarteEspace, espacesDeLAccueil } from "@/lib/espace-offre";
import { lireProfil } from "@/lib/compte";
import { vitrineCreem } from "@/lib/creem";
import { finsSansAttestation } from "@/lib/documents-eleve";
import { accesLabActif } from "@/lib/lab";
import { type Nouveaute, nouveautesDeLEleve } from "@/lib/nouveautes";
import { voitLesLives } from "@/lib/public-lives";
import { aDesInscriptions, aFaireHorsLecons, parcoursDe } from "@/lib/qualiopi/parcours";
import { exigerUtilisateur } from "@/lib/session";
import { FINE } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { marque } from "@/lib/marque";

export const metadata: Metadata = { title: "Accueil" };

// Accueil de l'élève : la leçon à reprendre d'abord, à la seconde près, puis le live du moment, puis ses formations
// (ouvertes, le Lab, celles dont l'accès est terminé), puis les offres qu'il n'a pas encore (« À découvrir »,
// lib/boutique.ts). `?achat=…` : retour d'un achat qui n'a pas pu partir vers Stripe (formule inconnue, lecture en
// échec). Avec la vitrine de la boutique Creem (2026-12-19, lib/creem.ts), « À découvrir » est une seule ligne, « Voir
// nos autres formations », qui l'ouvre : c'est là que l'élève choisit et paie.
export default async function Accueil({ searchParams }: PageProps<"/">) {
  const { achat, espace } = await searchParams;
  const utilisateur = await exigerUtilisateur();
  // L'admin lui-même n'a rien à suivre ici : son accueil est celui de l'administration. La connexion passe par
  // /connexion/arrivee (ARRIVEE), qui l'envoie à /admin sans montrer cette page ; ce renvoi-ci vaut pour qui ouvre « /
  // » déjà connecté (logo, « Accueil », ancien lien). En aperçu, l'utilisateur est le compte d'aperçu (ELEVE) :
  // l'accueil s'affiche, et « Espace élève » sans élève de test le garde ici (ACCUEIL_ELEVE_ADMIN). Le formateur et le
  // juré : components/formateur/redirection-formateur.tsx.
  if (utilisateur.role === "ADMIN" && !resterSurAccueilEleve(espace)) redirect("/admin");
  // Reprise, lives et accès dépendent de l'heure de la requête : jamais calculés au rendu préalable.
  await connection();
  const vitrine = vitrineCreem();
  const lecture = formationsDeLEleve(utilisateur.id);
  // Les lives et le Lab ne doivent pas empêcher l'élève de reprendre sa leçon : en cas d'échec, l'accueil s'en passe.
  const maintenant = new Date();
  // Formations finies sans attestation de fin éditée : la carte « attestation prête » s'en passe en cas d'échec, et en
  // aperçu (le miroir n'a pas les attestations de l'élève regardé). Lue en même temps que le reste.
  const lectureAttestations = utilisateur.apercu
    ? Promise.resolve(new Set<string>())
    : lecture
        .then((f) =>
          finsSansAttestation(
            utilisateur.id,
            f.filter((formation) => formation.acces.etat !== "termine" && formationFinie(formation)).map((formation) => formation.id),
          ),
        )
        .catch((erreur) => {
          console.error("[accueil] attestations de fin non lues", erreur);
          return new Set<string>();
        });
  const [formations, reprise, etapes, accesOuvert, voitLives, { direct, prochain, prochainProche }, labActif, offres, espaces, nouveautes, profil, parcours] =
    await Promise.all([
      lecture,
      lecture.then((f) => repriseDeLEleve(utilisateur, f)),
      // La prochaine leçon de chaque carte : le pied s'en passe en cas d'échec (pas de quoi bloquer l'accueil).
      lecture
        .then((f) => prochainesEtapes(utilisateur, f))
        .catch((erreur) => {
          console.error("[accueil] prochaines leçons non lues", erreur);
          return new Map<string, ProchaineEtape>();
        }),
      aUnAccesActif(utilisateur.id),
      // « Lives » ne se montre qu'à l'élève qui y a accès (lib/public-lives.ts) : la ligne du Lab et le repère des lives aussi.
      voitLesLives(utilisateur).catch((erreur) => {
        console.error("[accueil] accès aux lives non lu", erreur);
        return false;
      }),
      livesDeLAccueil(utilisateur).catch((erreur) => {
        console.error("[accueil] lives non lus", erreur);
        return { direct: null, prochain: null, prochainProche: false };
      }),
      // Le Lab n'existe pas quand la fonction est coupée (FONCTION_LAB, lib/marque.ts)
      (marque.lab ? accesLabActif(utilisateur.id) : Promise.resolve(null)).catch((erreur) => {
        console.error("[accueil] accès au Lab non lu", erreur);
        return null;
      }),
      // Le catalogue vient après les formations de l'élève : en cas d'échec (null, à distinguer d'un catalogue vide), une
      // ligne le dit à la place de la section.
      (vitrine ? Promise.resolve<OffreBoutique[]>([]) : offresDuCatalogue(utilisateur.id)).catch((erreur): OffreBoutique[] | null => {
        console.error("[accueil] offres à découvrir non lues", erreur);
        return null;
      }),
      // Espaces des tags en cours (bootcamp, lives, sujet de projet), en tête des formations : en cas d'échec (null), une
      // ligne le dit au-dessus des formations.
      espacesDeLAccueil(utilisateur.id).catch((erreur): CarteEspace[] | null => {
        console.error("[accueil] espaces non lus", erreur);
        return null;
      }),
      // Réponses à ses questions et livrables corrigés depuis sa dernière visite : l'accueil s'en passe en cas d'échec.
      lecture
        .then((f) =>
          nouveautesDeLEleve(
            utilisateur.id,
            f.filter((formation) => formation.acces.etat !== "termine").map((formation) => formation.id),
            maintenant,
          ),
        )
        .catch((erreur): Nouveaute[] => {
          console.error("[accueil] nouveautés non lues", erreur);
          return [];
        }),
      // Profil imprimé sur les attestations : sa carte s'en passe en cas d'échec.
      lireProfil(utilisateur.id).catch((erreur) => {
        console.error("[accueil] profil non lu", erreur);
        return null;
      }),
      // Sessions du stagiaire : ce qu'il doit signer ou remplir passe avant la leçon. L'accueil s'en passe en cas d'échec.
      aDesInscriptions(utilisateur.id)
        .then((inscrit) => (inscrit ? parcoursDe(utilisateur.id) : []))
        .catch((erreur) => {
          console.error("[accueil] parcours non lu", erreur);
          return [];
        }),
    ]);
  const sansAttestation = await lectureAttestations;

  // Une seule couverture par écran : la salle ouverte ou la présence à signer d'abord, puis la première démarche due
  const dus = parcours.filter(aFaireHorsLecons);
  const demarche = dus.find((p) => p.enCours || p.prochaine?.cle === "emargement") ?? dus[0] ?? null;

  // La ligne « Le Lab » mène aux lives : sans lives à voir, elle n'a pas lieu d'être.
  const lab = voitLives ? labActif : null;
  const ouvertes = formations.filter((f) => f.acces.etat !== "termine");
  const terminees = formations.filter((f) => f.acces.etat === "termine");
  // « Mes formations » compte ce qui se suit aujourd'hui ; les accès terminés ont leur propre groupe, dessous.
  const nombre = ouvertes.length + (lab ? 1 : 0) + (espaces?.length ?? 0);
  // Nom et entreprise des attestations : demandés une fois la première leçon terminée et une leçon déjà ouverte ici
  // (l'élève venu de Circle arrive avec des leçons terminées), jamais au premier passage, où seule la première leçon
  // compte ; ni en aperçu, qui n'écrit rien.
  const profilADemander =
    profil && !profil.confirmeLe && profil.aOuvertUneLecon && !utilisateur.apercu && ouvertes.some((f) => f.terminees > 0)
      ? { nom: utilisateur.nom, societe: profil.societe, adresse: profil.adresse }
      : null;
  // Le prochain live s'annonce quand rien n'est à reprendre, ou s'il a lieu sous 14 jours pour qui n'a pas la carte du Lab.
  const prochainUtile = !direct && prochain && (!reprise || (!lab && prochainProche)) ? prochain : null;
  // Rien à suivre : l'état vide mène lui-même à la vitrine Creem, la ligne « À découvrir » ferait doublon.
  const vitrineDansEtatVide = Boolean(vitrine) && !nombre && !terminees.length && Boolean(espaces) && !accesOuvert;
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-carte px-page py-page">
      <RetourAchatEncart raison={achat} />
      {/* Titre sobre, sans salutation */}
      <EntetePageEleve titre="Accueil" />

      {direct ? <BandeLive evenement={direct} /> : null}

      {demarche ? <CarteAFaire parcours={demarche} /> : null}

      {reprise && demarche ? (
        <RepriseSobre reprise={reprise} />
      ) : reprise ? (
        <div className="grid gap-4">
          <CarteReprendre reprise={reprise} />
          {reprise.premiereFois ? <Reperes lives={voitLives} /> : null}
        </div>
      ) : null}

      <CarteAttestationPrete formations={formations.filter((f) => sansAttestation.has(f.id))} />

      {prochainUtile ? <BandeLive evenement={prochainUtile} /> : null}

      {/* Ce qui est arrivé pour l'élève depuis son dernier passage (réponse à une question, livrable corrigé) ; rien à
          dire, pas de section (revue du 2026-12-04, B4). */}
      {nouveautes.length ? (
        <section aria-labelledby="titre-nouveautes" className="grid gap-3 pt-2">
          <h2 id="titre-nouveautes" className="titre-section">
            Depuis votre dernière visite
          </h2>
          <Liste aria-labelledby="titre-nouveautes">
            {nouveautes.map((nouveaute) => (
              <LigneNouveaute key={nouveaute.cle} nouveaute={nouveaute} maintenant={maintenant} />
            ))}
          </Liste>
        </section>
      ) : null}

      {/* Une liste pour tout ce que l'élève suit (2026-11-13, esprit Linear) : espaces, formations, le Lab, puis les accès
          terminés, éteints, en bas. Une ligne par entrée, toute la ligne mène à sa page. */}
      <section aria-labelledby="titre-formations" className="grid gap-3 pt-2">
        <h2 id="titre-formations" className="titre-section">
          {espaces?.length ? "Mes formations et espaces" : "Mes formations"}
        </h2>
        {nombre + terminees.length > 0 && !espaces ? <Indisponible quoi="Espaces indisponibles" /> : null}
        {nombre || terminees.length ? (
          <Liste aria-labelledby="titre-formations">
            {espaces?.map((carte) => (
              <LigneEspace key={carte.cle} carte={carte} />
            ))}
            {ouvertes.map((formation) => (
              <LigneFormation key={formation.id} formation={formation} prochaine={etapes.get(formation.slug) ?? null} />
            ))}
            {lab ? <LigneLab direct={direct} prochain={prochain} /> : null}
            {terminees.map((formation) => (
              <LigneFormation key={formation.id} formation={formation} prochaine={null} />
            ))}
          </Liste>
        ) : !espaces ? (
          // Un espace illisible peut être tout ce que l'élève a : ni « Aucune formation », ni « Vos formations arrivent ».
          <Indisponible />
        ) : !offres && !accesOuvert ? (
          // Sans le catalogue, l'état vide ne sait pas quoi proposer : il ne s'affiche que si toutes les lectures ont réussi.
          <Indisponible />
        ) : (
          <div className={cardVariants()}>
            {accesOuvert ? (
              <EtatVide
                Icone={Hourglass}
                titre="Vos formations arrivent"
                action={
                  prochain || direct ? (
                    <Link href="/evenements" className={buttonVariants({ variant: "outline" })}>
                      <CalendarDays data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
                      Voir les lives
                    </Link>
                  ) : null
                }
              >
                Votre accès est bien ouvert
              </EtatVide>
            ) : vitrine ? (
              <EtatVide
                Icone={BookOpen}
                titre="Aucune formation pour le moment"
                action={
                  <LienVitrine href={vitrine} className={buttonVariants({ variant: "outline" })}>
                    Voir nos formations
                  </LienVitrine>
                }
              >
                Après un achat, l’accès s’ouvre seul
              </EtatVide>
            ) : offres?.length ? (
              // Rien à suivre, mais des offres à découvrir juste en dessous : l'état vide y mène.
              <EtatVide
                Icone={BookOpen}
                titre="Aucune formation pour le moment"
                action={
                  <a href="#titre-a-decouvrir" className={buttonVariants({ variant: "outline" })}>
                    <ArrowDown data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
                    Voir les offres à découvrir
                  </a>
                }
              >
                Choisissez une offre ci-dessous
              </EtatVide>
            ) : (
              <EtatVide
                Icone={BookOpen}
                titre="Aucune formation pour le moment"
                action={
                  <LienContact className={buttonVariants({ variant: "outline" })}>
                    <Mail data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
                    Écrire à <Contact />
                  </LienContact>
                }
              >
                Après un achat, l’accès s’ouvre seul
              </EtatVide>
            )}
          </div>
        )}
      </section>

      {profilADemander ? <CarteProfil profil={profilADemander} /> : null}

      {vitrine ? (
        vitrineDansEtatVide ? null : (
          <section aria-labelledby="titre-a-decouvrir" className="grid gap-3 pt-1">
            <h2 id="titre-a-decouvrir" className="titre-section scroll-mt-page">
              À découvrir
            </h2>
            <Liste aria-labelledby="titre-a-decouvrir">
              <LigneLien
                externe
                href={vitrine}
                visuel={
                  <TuileIcone>
                    <Panier />
                  </TuileIcone>
                }
                titre="Voir nos autres formations"
                sous="Sur notre boutique en ligne"
              />
            </Liste>
          </section>
        )
      ) : offres?.length === 1 ? (
        <section aria-labelledby="titre-a-decouvrir" className="grid gap-3.5 pt-1">
          <h2 id="titre-a-decouvrir" className="titre-section scroll-mt-page">
            À découvrir
          </h2>
          {/* Une seule offre : carte en ligne (scène à gauche, premières étapes à droite), pas une carte esseulée dans un carrousel. */}
          <CarteOffre offre={offres[0]} disposition="ligne" />
        </section>
      ) : offres?.length ? (
        <section aria-labelledby="titre-a-decouvrir" className="pt-1">
          <Carousel aria-label="Offres à découvrir" slidesPerPage="auto" className="gap-3.5">
            <div className="flex items-center gap-2.5">
              <h2 id="titre-a-decouvrir" className="titre-section scroll-mt-page">
                À découvrir
              </h2>
              <span className="donnee text-ink-3">{offres.length}</span>
              {/* Tout tient dans la rangée : pas de Précédent ni de Suivant, éteints tous deux. */}
              <span className="ml-auto flex gap-2 has-[[data-slot=carousel-previous][data-disabled]]:has-[[data-slot=carousel-next][data-disabled]]:hidden">
                <CarouselPrevious aria-label="Offres précédentes">
                  <ChevronLeft strokeWidth={1.75} aria-hidden="true" />
                </CarouselPrevious>
                <CarouselNext aria-label="Offres suivantes">
                  <ChevronRight strokeWidth={1.75} aria-hidden="true" />
                </CarouselNext>
              </span>
            </div>
            <CarouselViewport>
              <CarouselContent>
                {offres.map((offre) => (
                  <CarouselItem key={offre.id}>
                    <CarteOffre offre={offre} />
                  </CarouselItem>
                ))}
              </CarouselContent>
            </CarouselViewport>
          </Carousel>
        </section>
      ) : offres ? null : (
        <section aria-labelledby="titre-a-decouvrir" className="grid gap-3.5 pt-1">
          <h2 id="titre-a-decouvrir" className="titre-section scroll-mt-page">
            À découvrir
          </h2>
          <Indisponible />
        </section>
      )}
    </main>
  );
}

// Lecture en échec (espaces, catalogue) : une ligne discrète à la place de ce qui manque, jamais un état vide trompeur.
function Indisponible({ quoi = "Indisponible" }: { quoi?: string }) {
  return (
    <p className="texte-meta flex items-center gap-2 text-ink-3">
      <CloudOff className="size-4 flex-none" strokeWidth={1.75} aria-hidden="true" />
      {quoi} pour l’instant, rechargez la page
    </p>
  );
}

// Repères du premier passage, jusqu'à la première leçon commencée (E-08) ; celui des lives seulement pour qui en voit
function Reperes({ lives }: { lives: boolean }) {
  const repere = "flex items-center gap-2.5 texte-meta text-ink-2";
  const tuile = "grid size-7 flex-none place-items-center rounded-tuile bg-accent-soft text-ink-2 [&_svg]:size-4";
  return (
    <ul aria-label="Pour bien commencer" className={cn("grid gap-x-6 gap-y-2.5", lives ? "@min-[760px]:grid-cols-3" : "@min-[760px]:grid-cols-2")}>
      <li className={repere}>
        <span className={tuile}>
          <RotateCcw strokeWidth={1.75} aria-hidden="true" />
        </span>
        Chaque leçon reprend là où vous l’avez laissée.
      </li>
      <li className={repere}>
        <span className={tuile}>
          <MessageCircleQuestion strokeWidth={1.75} aria-hidden="true" />
        </span>
        Une question{FINE}? Posez-la sous la leçon.
      </li>
      {lives ? (
        <li className={repere}>
          <span className={tuile}>
            <CalendarDays strokeWidth={1.75} aria-hidden="true" />
          </span>
          <span>
            Les lives ont leur page{FINE}:{" "}
            <Link href="/evenements" className="lien">
              Lives
            </Link>
            .
          </span>
        </li>
      ) : null}
    </ul>
  );
}

// Toutes les leçons publiées terminées (jalons exclus) : même règle que l'attestation de fin (onglet Attestations de Mon compte).
function formationFinie(formation: { totalLecons: number; terminees: number }) {
  return formation.totalLecons > 0 && formation.terminees >= formation.totalLecons;
}
