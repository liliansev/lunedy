import { Archive, ArrowLeft, CalendarDays, Check, ChevronDown, ChevronRight, Circle, ExternalLink, TriangleAlert, Users, Wrench } from "lucide-react";
import { clientStripe } from "@/lib/stripe";
import { creemActif, creemTestDisponible } from "@/lib/creem";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { type ReactNode, Suspense } from "react";
import { buttonVariants } from "@/components/admin/controles";
import { dateColonne } from "@/components/admin/date-colonne";
import { EntetePage } from "@/components/admin/entete-page";
import { heureParis, jourSemaineParis, ORIGINE } from "@/components/admin/offres/affichage";
import { type BilanEtape, type BilanOffre, bilanOffre, type LigneBilan } from "@/components/admin/offres/bilan";
import { EtapesOffre, LienVersEtape, NoeudEtape } from "@/components/admin/offres/etapes";
import { ETAPES, LIBELLE_ETAT, lireVue, SUIVIS } from "@/components/admin/offres/etapes-definition";
import { AjouterParticipant, BoutonDupliquerOffre, DesarchiverOffre, MenuOffre } from "@/components/admin/offres/fenetres";
import { FormulaireApresAchat } from "@/components/admin/offres/formulaire-apres-achat";
import { FormulaireGroupes } from "@/components/admin/offres/formulaire-groupes";
import { FormulaireInscriptions } from "@/components/admin/offres/formulaire-inscriptions";
import { FormulaireVitrine } from "@/components/admin/offres/formulaire-vitrine";
import { FormulesOffre } from "@/components/admin/offres/formules";
import { PublicationVitrine } from "@/components/admin/offres/publication";
import { CADRE, SqueletteOffre } from "@/components/admin/offres/squelettes";
import { BadgeDirect } from "@/components/evenements/badge-direct";
import { Etat } from "@/components/etat";
import { EtatVide } from "@/components/etat-vide";
import { Tag } from "@/components/tag";
import { libelleDuree } from "@/lib/durees-offre";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ContenuMarkdown } from "@/components/lecon/contenu-markdown";
import { partiesParis } from "@/lib/heure-paris";
import { initiales, teinteAvatar } from "@/lib/initiales";
import { fonctionActive } from "@/lib/fonctions";
import { exigerAdmin, utilisateurCourant } from "@/lib/session";
import { finDesInscriptions } from "@/lib/validations/offres";
import { FINE, formaterNombre, guillemets, INSECABLE, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { nomDeCopie, nomOffre, type OffreDetail, offreAdmin, tagsDonnables } from "@/lib/vitrines";

// Titre de l'onglet au nom de l'offre ; un visiteur qui n'est pas admin n'apprend rien. Offre inconnue : la page
// introuvable dédiée (./not-found.tsx).
export async function generateMetadata({ params }: PageProps<"/admin/offres/[id]">): Promise<Metadata> {
  const utilisateur = await utilisateurCourant();
  if (utilisateur?.role !== "ADMIN") return { title: "Offre" };
  const nom = await nomOffre((await params).id);
  if (!nom) notFound();
  return { title: `${nom} · Offre` };
}

// Passés : les plus récents, le reste se lit dans la page Lives.
const LIVES_PASSES_VISIBLES = 3;

const pluriel = (n: number, mot: string, pluriel = `${mot}s`) => (n > 1 ? pluriel : mot);

// Page d'un groupe d'accès (formations, lives, réglages de bootcamp).
const pageDuTag = (id: string) => `/admin/groupes/${id}`;

export default function PageOffre({ params, searchParams }: PageProps<"/admin/offres/[id]">) {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-5 px-4 py-contenu sm:px-5">
      <LienRetour />
      <Suspense fallback={<SqueletteOffre />}>
        <Offre params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

function LienRetour() {
  return (
    <Link href="/admin/offres" className="cible-tactile relative inline-flex w-fit items-center gap-2 text-sm text-ink-2 transition-colors hover:text-ink">
      <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
      Offres
    </Link>
  );
}

// Une partie d'une carte (Contenu) : intitulé et compte, action à droite, puis les lignes.
function Partie({ titre, compte, action, children }: { titre: string; compte?: number; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid border-b border-line last:border-b-0">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 pt-3.5 pb-2">
        <h3 className="titre-carte">
          {/* L'espace finit le même nœud de texte que le mot : seule, Chrome l'ignore et le nom accessible colle le compte
              au mot (« Formules0 ») */}
          {compte !== undefined ? `${titre} ` : titre}
          {compte !== undefined ? <span className="donnee ml-1 text-xs font-medium text-ink-3">{formaterNombre(compte)}</span> : null}
        </h3>
        {action}
      </div>
      {children}
    </div>
  );
}

// Page d'une offre : sa configuration en six étapes (Accès, Formules, Inscriptions, Vitrine, Après l'achat,
// Publication), puis son suivi (Contenu, Participants), toutes rendues ici et montrées une à une par le shell client
// (components/admin/offres/etapes.tsx, ?etape=<clé>). Sans ?etape, la première étape à faire, ou Publication si tout
// est fait. Archivée, l'offre se lit sans rien modifier, jusqu'à « Désarchiver ».
async function Offre({ params, searchParams }: Pick<PageProps<"/admin/offres/[id]">, "params" | "searchParams">) {
  await exigerAdmin();
  // L'état des inscriptions et les lives à venir dépendent de l'heure de la requête.
  await connection();
  const [{ id }, recherche] = await Promise.all([params, searchParams]);
  const offre = await offreAdmin(id);
  if (!offre) notFound();
  // Les groupes archivés ne se proposent plus, sauf ceux que l'offre donne déjà. Nom proposé pour une copie.
  // Lives coupés dans les réglages (Fonctions) : le suivi de l'offre n'en parle pas.
  const [donnables, nomCopie, lives] = await Promise.all([tagsDonnables(offre.tags.map((t) => t.id)), nomDeCopie(offre.id), fonctionActive("lives")]);
  const { ventes } = offre;
  const reference = { id: offre.id, nom: offre.nom };
  const archivee = offre.archiveeLe !== null;
  // Clé de l'installation pour l'organisme unique, compte relié par Connect pour un organisme du registre
  const venteDisponible = offre.creemTest ? creemActif(true) : clientStripe() !== null || creemActif();
  const bilan = bilanOffre(offre, { venteDisponible });
  const adresseVitrine = `/offres/${offre.slug}`;
  const lienVitrine = (
    <Link href={adresseVitrine} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline", size: "sm" })}>
      {offre.publiee ? "Voir la vitrine" : "Aperçu de la vitrine"}
      <ExternalLink strokeWidth={1.75} aria-hidden="true" />
      <span className="sr-only">(nouvel onglet)</span>
    </Link>
  );
  const copie = nomCopie ?? `${offre.nom} (copie)`;

  // En-tête et bandeau d'archive, rendus dans le shell : ses fenêtres (archiver, supprimer, dupliquer) savent ce qui
  // n'est pas enregistré dans les étapes. Un seul verdict de vente (bilan.verdict, le même que la liste des offres), seul
  // sur sa ligne (2026-11-13) : l'état des inscriptions se lit dans la liste des étapes, « 2 inscrits sur 5 places » dit
  // les places. Archivée : « Dupliquer » en bouton direct, sauf si elle se supprime encore (offre de test, ou jamais
  // vendue) : alors le menu, sans « Archiver ».
  const { verdict } = bilan;
  const entete = (
    <>
      <EntetePage
        titre={typographie(offre.nom)}
        total={ventes.inscrits}
        totalAvecFiltres
        unite={
          ventes.placesMax === null ? (
            pluriel(ventes.inscrits, "inscrit")
          ) : (
            <>
              {pluriel(ventes.inscrits, "inscrit")} sur <span className="donnee text-sm text-ink-2">{formaterNombre(ventes.placesMax)}</span>{" "}
              {pluriel(ventes.placesMax, "place")}
            </>
          )
        }
        description={
          <Etat ton={verdict.ton} detail={verdict.detail}>
            {verdict.libelle}
          </Etat>
        }
        action={archivee && !offre.supprimable ? <BoutonDupliquerOffre offre={reference} nomCopie={copie} /> : undefined}
        menu={
          archivee && !offre.supprimable ? undefined : (
            <MenuOffre
              offre={reference}
              nomCopie={copie}
              formulesEnVente={offre.formules.filter((f) => f.enVente).length}
              supprimable={offre.supprimable}
              participants={offre.participants.length}
              test={offre.creemTest}
              archivee={archivee}
            />
          )
        }
      />

      {offre.archiveeLe ? (
        <Alert variant="info">
          <Archive strokeWidth={1.75} aria-hidden="true" />
          <AlertTitle>Offre archivée le {finDesInscriptions(offre.archiveeLe)}</AlertTitle>
          <AlertDescription className="grid justify-items-start gap-2.5">
            <p className="max-w-texte">
              Hors de la vente et du catalogue{FINE}; ses élèves gardent leurs accès. Désarchivée, elle redevient modifiable, sans rien remettre en vente.
            </p>
            <DesarchiverOffre offre={reference} />
          </AlertDescription>
        </Alert>
      ) : null}
    </>
  );

  return (
    <EtapesOffre
      entete={entete}
      lectureSeule={archivee}
      etapes={bilan.etapes.map(({ cle, titre, etat, resume, facultative }) => ({ cle, titre, etat, resume, facultative }))}
      suivis={[
        { cle: "contenu", titre: SUIVIS[0].titre, compte: offre.formations.length },
        { cle: "participants", titre: SUIVIS[1].titre, compte: offre.participants.length },
      ]}
      initiale={lireVue(recherche.etape) ?? bilan.parDefaut}
      parDefaut={bilan.parDefaut}
      panneaux={{
        acces: {
          description: archivee ? "Les groupes d’accès que chaque achat donnait" : "Les groupes d’accès que chaque achat donne",
          contenu: <EtapeAcces offre={offre} donnables={donnables} lives={lives} />,
        },
        formules: {
          description: archivee ? "Retirées de la vente à l’archivage" : "Les façons de payer, chacune avec son lien de paiement",
          contenu: (
            <div className={CADRE}>
              <FormulesOffre
                offre={reference}
                formules={offre.formules}
                inscriptions={ventes}
                disponible={venteDisponible}
                prestataire={creemActif() || offre.creemTest ? "CREEM" : "STRIPE"}
                test={offre.creemTest}
                testDisponible={creemTestDisponible()}
                tagsDonnes={offre.tags.length}
                lectureSeule={archivee}
              />
            </div>
          ),
        },
        inscriptions: {
          // Closes ou complètes : la phrase dit comment rouvrir, pas « facultatif » (2026-11-13)
          description: archivee ? (
            "Fermées depuis l’archivage"
          ) : ventes.raison === "terminees" ? (
            "Repoussez la date ou retirez-la pour rouvrir"
          ) : ventes.raison === "complet" ? (
            "Ajoutez des places ou retirez la limite pour rouvrir"
          ) : (
            <>Facultatif{FINE}: sans limite, elles restent ouvertes</>
          ),
          contenu: (
            <div className={CADRE}>
              {archivee ? (
                <p className="texte-meta px-4 py-3.5 text-ink-2">
                  <Etat ton="neutre" detail="offre archivée">
                    Fermées
                  </Etat>
                </p>
              ) : (
                <FormulaireInscriptions
                  offreId={offre.id}
                  valeurs={{
                    jour: ventes.fin ? partiesParis(ventes.fin).jour : "",
                    heure: ventes.fin ? partiesParis(ventes.fin).heure : "",
                    places: ventes.placesMax === null ? "" : String(ventes.placesMax),
                  }}
                />
              )}
            </div>
          ),
        },
        vitrine: {
          description: archivee ? "Retirée du catalogue à l’archivage" : "La page de l’offre au catalogue des élèves",
          contenu: (
            <div className={CADRE}>
              {archivee ? (
                <div className="grid gap-1 px-4 py-3.5">
                  <p className="text-sm font-medium">{typographie(offre.nom)}</p>
                  {offre.accroche ? <p className="texte-meta truncate text-ink-2">{typographie(offre.accroche)}</p> : null}
                </div>
              ) : (
                <FormulaireVitrine
                  offreId={offre.id}
                  valeurs={{
                    nom: offre.nom,
                    slug: offre.slug,
                    accroche: offre.accroche ?? "",
                    presentation: offre.presentation ?? "",
                    debut: offre.debut ? partiesParis(offre.debut).jour : "",
                    fin: offre.fin ? partiesParis(offre.fin).jour : "",
                  }}
                  publiee={offre.publiee}
                />
              )}
            </div>
          ),
        },
        "apres-achat": {
          description: archivee ? "Le message et le bouton montrés après un achat" : <>Facultatif{FINE}: un message et un bouton après l’achat</>,
          contenu: (
            <div className={CADRE}>
              {archivee ? (
                <div className="grid gap-2 px-4 py-3.5">
                  {offre.merciMessage ? <ContenuMarkdown source={offre.merciMessage} /> : <p className="texte-meta text-ink-3">Aucun message.</p>}
                  {offre.merciBoutonLibelle ? (
                    <p className="texte-meta text-ink-2">
                      Bouton{FINE}: {offre.merciBoutonLibelle} · <span className="donnee">{offre.merciBoutonUrl}</span>
                    </p>
                  ) : null}
                </div>
              ) : (
                <FormulaireApresAchat
                  offreId={offre.id}
                  valeurs={{ message: offre.merciMessage ?? "", libelle: offre.merciBoutonLibelle ?? "", url: offre.merciBoutonUrl ?? "" }}
                />
              )}
            </div>
          ),
        },
        publication: {
          description: archivee ? "Ce que chaque étape réglait, en lecture seule" : "La vente, la vitrine, puis ce qui reste à régler",
          contenu: <EtapePublication offre={offre} bilan={bilan} lienVitrine={archivee ? null : lienVitrine} />,
        },
        contenu: {
          description: "Ce que l’offre ouvre à ses élèves",
          contenu: (
            <div className={CADRE}>
              {/* Les groupes et ce que chacun ouvre vivent ici, la seule liste (2026-11-13) : l'étape Accès n'en garde qu'une
                  ligne sous son champ */}
              <Partie titre="Groupes d’accès" compte={offre.tags.length}>
                <div className="border-t border-line">
                  <TagsDonnes offre={offre} lives={lives} />
                </div>
              </Partie>
              <Formations offre={offre} />
              {lives ? <Lives offre={offre} /> : null}
              <Exercices offre={offre} />
            </div>
          ),
        },
        participants: {
          description: "Les élèves qui ont un accès venu de l’offre",
          action: offre.tags.length && !archivee ? <AjouterParticipant offre={reference} /> : null,
          contenu: (
            <div className={CADRE}>
              <Participants offre={offre} />
            </div>
          ),
        },
      }}
    />
  );
}

// Étape Accès : les groupes d'accès donnés, choisis sur place, et une ligne sous le champ (ce qu'ils ouvrent, lien vers
// Contenu, qui liste chaque groupe avec sa page). Archivée : la liste des groupes en lecture seule.
function EtapeAcces({ offre, donnables, lives }: { offre: OffreDetail; donnables: Awaited<ReturnType<typeof tagsDonnables>>; lives: boolean }) {
  const archivee = offre.archiveeLe !== null;
  const tagsArchives = offre.tags.filter((t) => t.archiveLe);
  if (archivee) {
    return (
      <div className={CADRE}>
        <TagsDonnes offre={offre} lives={lives} />
      </div>
    );
  }
  return (
    <div className={CADRE}>
      {tagsArchives.length ? (
        <div className="border-b border-line px-4 py-3">
          <Alert variant="attention">
            <TriangleAlert strokeWidth={1.75} aria-hidden="true" />
            <AlertDescription>
              {tagsArchives.length > 1 ? "Les groupes d’accès " : "Le groupe d’accès "}
              {tagsArchives.map((t) => guillemets(t.nom)).join(", ")} {tagsArchives.length > 1 ? "sont archivés" : "est archivé"}
              {FINE}: l’offre {tagsArchives.length > 1 ? "les" : "le"} donne toujours à chaque achat. Retirez-{tagsArchives.length > 1 ? "les" : "le"} de ses
              groupes, ou désarchivez-{tagsArchives.length > 1 ? "les" : "le"} dans Groupes d’accès.
            </AlertDescription>
          </Alert>
        </div>
      ) : null}
      <FormulaireGroupes
        offre={{ id: offre.id, nom: offre.nom }}
        tags={donnables.map(({ formations, ...t }) => ({ ...t, ouvre: formations.map((f) => f.titre) }))}
        choisis={offre.tags.map((t) => t.id)}
        durees={Object.fromEntries(offre.tags.flatMap((t) => (t.jours ? [[t.id, t.jours]] : [])))}
      />
    </div>
  );
}

// Étape Publication, dans l'ordre de la décision : où en est la vente (deux états nets : les liens de paiement
// encaissent-ils, la vitrine est-elle dans le catalogue, avec son interrupteur juste là), puis seulement ce qui reste à
// régler, les étapes en ordre repliées. Archivée : tout se lit, rien ne se règle.
function EtapePublication({ offre, bilan, lienVitrine }: { offre: OffreDetail; bilan: BilanOffre; lienVitrine: ReactNode }) {
  const archivee = offre.archiveeLe !== null;
  const recapitulees = bilan.etapes.filter((e) => e.cle !== "publication");
  const aRegler = archivee ? [] : recapitulees.filter((e) => e.etat === "a-faire" || e.etat === "a-corriger");
  const enOrdre = archivee ? recapitulees : recapitulees.filter((e) => !aRegler.includes(e));
  const numero = (cle: string) => ETAPES.findIndex((e) => e.cle === cle) + 1;
  return (
    <div className="grid gap-5">
      {archivee ? null : (
        <div className={CADRE}>
          <Liens offre={offre} bilan={bilan} />
          <div className="grid gap-3 border-t border-line px-4 py-3.5">
            <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
              <PublicationVitrine offreId={offre.id} publiee={offre.publiee} adresse={`/offres/${offre.slug}`} />
              {lienVitrine}
            </div>
          </div>
        </div>
      )}

      {aRegler.length ? (
        <div className="grid gap-2">
          <h3 className="titre-carte">À régler</h3>
          <ol className={cn(CADRE, "grid")} aria-label="Étapes à régler">
            {aRegler.map((etape) => (
              <LigneRecapitulatif key={etape.cle} etape={etape} numero={numero(etape.cle)} archivee={false} />
            ))}
          </ol>
        </div>
      ) : null}

      {enOrdre.length ? (
        archivee ? (
          <ol className={cn(CADRE, "grid")} aria-label="Récapitulatif des étapes">
            {enOrdre.map((etape) => (
              <LigneRecapitulatif key={etape.cle} etape={etape} numero={numero(etape.cle)} archivee />
            ))}
          </ol>
        ) : (
          <Collapsible className={CADRE}>
            <CollapsibleTrigger className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-medium text-ink-2 hover:bg-hover">
              <span className="flex items-center gap-2.5">
                <Check className="size-4 text-success-text" strokeWidth={2} aria-hidden="true" />
                {`${formaterNombre(enOrdre.length)} ${pluriel(enOrdre.length, "étape")} en ordre`}
              </span>
              <ChevronDown data-chevron className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
            </CollapsibleTrigger>
            <CollapsiblePanel>
              <ol className="grid border-t border-line" aria-label="Étapes en ordre">
                {enOrdre.map((etape) => (
                  <LigneRecapitulatif key={etape.cle} etape={etape} numero={numero(etape.cle)} archivee={false} />
                ))}
              </ol>
            </CollapsiblePanel>
          </Collapsible>
        )
      ) : null}
    </div>
  );
}

// Premier des deux états de la vente : les liens de paiement acceptent-ils les achats (vitrine publiée ou non), et
// sinon pourquoi, chaque cause avec son étape.
function Liens({ offre, bilan }: { offre: OffreDetail; bilan: BilanOffre }) {
  const partiel = bilan.blocages.length > 0 && bilan.blocages.every((b) => b.partiel);
  // Inscriptions closes à leur date : l'en-tête dit déjà « Terminée » ; ici, les liens en pause et le chemin pour rouvrir,
  // sans alerte (2026-11-13). Les autres causes restent listées.
  const terminee = bilan.blocages.some((b) => b.terminee);
  const autres = bilan.blocages.filter((b) => !b.terminee);
  return (
    <div className="grid gap-2 px-4 py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p className="text-sm font-medium">Liens de paiement</p>
        {bilan.vendable ? (
          <Etat ton="succes">Acceptent les achats</Etat>
        ) : terminee ? (
          <Etat ton="neutre">En pause</Etat>
        ) : partiel ? (
          <Etat ton="attention">Un lien n’accepte aucun achat</Etat>
        ) : (
          <Etat ton={offre.publiee ? "attention" : "neutre"}>N’acceptent aucun achat</Etat>
        )}
      </div>
      {bilan.vendable ? (
        <p className="texte-meta text-ink-3">
          À coller sur votre page de vente (étape{" "}
          <LienVersEtape vers="formules" className="lien">
            Formules
          </LienVersEtape>
          )
        </p>
      ) : (
        <ul className="texte-meta grid gap-1 text-ink-2">
          {terminee ? (
            <li className="text-ink-3">
              Pour reprendre la vente, rouvrez les inscriptions (étape{" "}
              <LienVersEtape vers="inscriptions" className="lien">
                Inscriptions
              </LienVersEtape>
              )
            </li>
          ) : null}
          {autres.map((b) => (
            <li key={b.texte} className="flex min-w-0 items-start gap-2">
              <TriangleAlert className="mt-px size-3.5 flex-none text-warn-text" strokeWidth={1.75} aria-hidden="true" />
              <span className="min-w-0 text-pretty">
                {b.texte}{" "}
                <LienVersEtape vers={b.cle} className="lien">
                  {`Étape ${ETAPES.find((e) => e.cle === b.cle)?.titre ?? ""}`}
                </LienVersEtape>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const ICONE_LIGNE: Record<LigneBilan["ton"], ReactNode> = {
  fait: <Check className="mt-px size-3.5 flex-none text-success-text" strokeWidth={2} aria-hidden="true" />,
  manque: <Circle className="mt-px size-3.5 flex-none text-ink-3" strokeWidth={1.75} aria-hidden="true" />,
  corriger: <TriangleAlert className="mt-px size-3.5 flex-none text-warn-text" strokeWidth={1.75} aria-hidden="true" />,
};
const SR_LIGNE: Record<LigneBilan["ton"], string> = { fait: "Fait", manque: "Manque", corriger: "À corriger" };

// Une étape du récapitulatif : son nœud, son titre et son état, ce qui est fait ou manque, et « Modifier » (« Voir »
// archivée) ; au téléphone, le lien reste sur la ligne du titre.
function LigneRecapitulatif({ etape, numero, archivee }: { etape: BilanEtape; numero: number; archivee: boolean }) {
  return (
    <li className="grid grid-cols-[24px_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 border-b border-line px-4 py-3.5 last:border-b-0">
      <NoeudEtape etat={etape.etat} numero={numero} />
      <div className="grid min-w-0 gap-1.5">
        <p className="text-sm font-medium">
          {etape.titre}
          <span className="texte-meta font-normal text-ink-3">
            {" · "}
            {archivee ? "lecture seule" : LIBELLE_ETAT[etape.etat].toLowerCase()}
          </span>
        </p>
        <ul className="grid gap-1">
          {etape.lignes.map((ligne) => (
            <li
              key={ligne.texte}
              className={cn(
                "texte-meta flex min-w-0 items-start gap-2",
                ligne.ton === "fait" ? "text-ink-2" : ligne.ton === "corriger" ? "text-warn-text" : "text-ink-3",
              )}
            >
              {ICONE_LIGNE[ligne.ton]}
              <span className="min-w-0 text-pretty">
                <span className="sr-only">{`${SR_LIGNE[ligne.ton]}${FINE}: `}</span>
                {ligne.texte}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <LienVersEtape
        vers={etape.cle}
        aria-label={`${archivee ? "Voir" : "Modifier"} l’étape ${etape.titre}`}
        className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-my-1 -mr-2")}
      >
        {archivee ? "Voir" : "Modifier"}
      </LienVersEtape>
    </li>
  );
}

// Groupes d'accès que l'offre donne : la pastille, ce que chacun ouvre (formations, lives, réglages de bootcamp), et sa page.
function TagsDonnes({ offre, lives }: { offre: OffreDetail; lives: boolean }) {
  if (!offre.tags.length) {
    return <p className="texte-meta px-4 py-3.5 text-ink-3">Aucun groupe d’accès{FINE}: un acheteur n’aurait accès à rien</p>;
  }
  return (
    <ul className="grid" aria-label={`Groupes d’accès donnés par ${offre.nom}`}>
      {offre.tags.map((t) => {
        const reglages = [
          lives && t.suiviPresence ? "présence suivie" : null,
          lives && t.themesLives ? "thèmes des lives" : null,
          t.sujetProjet ? "sujet de projet" : null,
        ].filter(Boolean);
        return (
          <li
            key={t.id}
            className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-b border-line px-4 py-3 last:border-b-0 hover:bg-hover"
          >
            <div className="grid min-w-0 justify-items-start gap-1.5">
              <Link
                href={pageDuTag(t.id)}
                aria-label={`Groupe d’accès ${t.nom}`}
                className="max-w-full after:absolute after:inset-0 [&:hover_.nom]:text-accent-text"
              >
                <Tag nom={t.nom} couleur={t.couleur} signe inactif={t.archiveLe ? "archivé" : undefined} className="nom max-w-full" />
              </Link>
              <span className="texte-meta text-pretty text-ink-3">
                {t.formations.length ? (
                  <>
                    Ouvre{FINE}:{" "}
                    {t.formations.map((f, i) => (
                      <span key={f.id}>
                        {i ? ", " : ""}
                        <span className="text-ink-2">{typographie(f.titre)}</span>
                        {f.statut === "BROUILLON" ? " (brouillon)" : ""}
                      </span>
                    ))}
                  </>
                ) : (
                  "Aucune formation"
                )}
                {lives && t.accesLives ? " · accès aux lives" : ""}
                {lives && t.lives ? ` · public de ${t.lives} live${t.lives > 1 ? "s" : ""}` : ""}
                {t.jours ? ` · pendant ${libelleDuree(t.jours)}` : ""}
                {reglages.length ? ` · ${reglages.join(", ")}` : ""}
                {t.archiveLe ? " · groupe archivé" : ""}
              </span>
            </div>
            <ChevronRight className="size-4 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
          </li>
        );
      })}
    </ul>
  );
}

function Formations({ offre }: { offre: OffreDetail }) {
  return (
    <Partie titre="Formations" compte={offre.formations.length}>
      {offre.formations.length ? (
        <ul className="grid pb-1.5">
          {offre.formations.map((f) => (
            <li key={f.id} className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border-t border-line px-4 py-2.5">
              <div className="grid min-w-0 gap-0.5">
                <Link
                  href={`/admin/formations/${f.id}`}
                  className="truncate text-sm font-medium transition-colors after:absolute after:inset-0 hover:text-accent-text"
                >
                  {typographie(f.titre)}
                </Link>
                <span className="texte-meta text-ink-3">
                  <span className="donnee text-xs text-ink-2">{formaterNombre(f.lecons)}</span> {pluriel(f.lecons, "leçon")}
                  {f.publiees !== f.lecons ? (
                    <>
                      , <span className="donnee text-xs text-ink-2">{formaterNombre(f.publiees)}</span> {pluriel(f.publiees, "publiée")}
                    </>
                  ) : null}
                  {" · "}
                  {f.exercices ? (
                    <>
                      <span className="donnee text-xs text-ink-2">{formaterNombre(f.exercices)}</span> {pluriel(f.exercices, "livrable")} à rendre
                    </>
                  ) : (
                    "aucun livrable à rendre"
                  )}
                </span>
              </div>
              {f.statut === "PUBLIEE" ? <Etat ton="succes">Publiée</Etat> : <Etat ton="creux">Brouillon</Etat>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="texte-meta border-t border-line px-4 py-3 text-ink-3">
          Aucune formation{FINE}: voir l’étape{" "}
          <LienVersEtape vers="acces" className="lien">
            Accès
          </LienVersEtape>
        </p>
      )}
    </Partie>
  );
}

// Un live : jour et heure de Paris en mono, titre, « En direct » s'il est en cours.
function LigneLive({ live, maintenant, passe }: { live: OffreDetail["lives"]["aVenir"][number]; maintenant: Date; passe?: boolean }) {
  const direct = live.debut <= maintenant && live.fin >= maintenant;
  return (
    <li className="grid gap-x-4 gap-y-0.5 border-t border-line px-4 py-2.5 @min-[560px]:grid-cols-[236px_minmax(0,1fr)] @min-[560px]:items-center">
      <span className={cn("donnee text-[0.8125rem]", passe ? "text-ink-3" : "text-ink-2")}>
        {jourSemaineParis(live.debut, maintenant)} · {heureParis(live.debut)}
        {FINE}–{FINE}
        {heureParis(live.fin)}
      </span>
      <span className="flex min-w-0 items-center gap-2">
        {direct ? <BadgeDirect className="flex-none" /> : null}
        <span className={cn("truncate text-sm", passe ? "text-ink-2" : "font-medium text-ink")}>{typographie(live.titre)}</span>
      </span>
    </li>
  );
}

function Lives({ offre }: { offre: OffreDetail }) {
  const { aVenir, passes } = offre.lives;
  const visibles = passes.slice(0, LIVES_PASSES_VISIBLES);
  return (
    <Partie
      titre="Lives"
      compte={aVenir.length + passes.length}
      action={
        <Link href="/admin/evenements" className={buttonVariants({ variant: "outline", size: "sm" })}>
          <CalendarDays strokeWidth={1.75} aria-hidden="true" />
          Gérer les lives
        </Link>
      }
    >
      {aVenir.length || passes.length ? (
        <div className="grid pb-1.5">
          <p className="surtitre border-t border-line px-4 pt-2.5 pb-1.5">À venir</p>
          {aVenir.length ? (
            <ul className="grid">
              {aVenir.map((l) => (
                <LigneLive key={l.id} live={l} maintenant={offre.maintenant} />
              ))}
            </ul>
          ) : (
            <p className="texte-meta border-t border-line px-4 py-2.5 text-ink-3">Aucun live à venir pour cette offre</p>
          )}
          {visibles.length ? (
            <>
              <p className="surtitre border-t border-line px-4 pt-2.5 pb-1.5">
                Passés
                {passes.length > visibles.length ? ` · ${formaterNombre(visibles.length)} sur ${formaterNombre(passes.length)}` : ""}
              </p>
              <ul className="grid">
                {visibles.map((l) => (
                  <LigneLive key={l.id} live={l} maintenant={offre.maintenant} passe />
                ))}
              </ul>
            </>
          ) : null}
        </div>
      ) : (
        <div className="border-t border-line">
          {offre.tags.some((t) => t.accesLives) ? (
            <EtatVide Icone={CalendarDays} titre="Aucun live réservé à cette offre" className="py-7">
              Ses inscrits voient les lives ouverts à tous
            </EtatVide>
          ) : (
            <EtatVide Icone={CalendarDays} titre="Aucun live pour cette offre" className="py-7">
              Réservez un live à ses groupes d’accès
            </EtatVide>
          )}
        </div>
      )}
    </Partie>
  );
}

function Exercices({ offre }: { offre: OffreDetail }) {
  const n = offre.depotsEnAttente;
  return (
    <Partie
      titre="Livrables à corriger"
      compte={n}
      action={
        n ? (
          <Link href="/admin/ateliers" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Wrench strokeWidth={1.75} aria-hidden="true" />
            Corriger
          </Link>
        ) : null
      }
    >
      <p className="texte-meta border-t border-line px-4 py-3 text-ink-2">
        {n ? (
          <>
            <span className="donnee text-ink">{formaterNombre(n)}</span> {pluriel(n, "livrable")} {n > 1 ? "attendent" : "attend"} une correction
          </>
        ) : (
          <span className="text-ink-3">Aucun livrable n’attend de correction</span>
        )}
      </p>
    </Partie>
  );
}

function Participants({ offre }: { offre: OffreDetail }) {
  const { participants } = offre;
  if (!participants.length) {
    return (
      <EtatVide Icone={Users} titre="Aucun élève pour l’instant" className="py-8">
        Ils arrivent par un achat, ou par vous
      </EtatVide>
    );
  }
  const total = offre.tags.length;
  return (
    <div className="@container grid">
      <div
        className="surtitre hidden grid-cols-[minmax(0,1fr)_128px_128px] gap-x-4 border-b border-line bg-surface-2 px-4 py-2.5 @min-[640px]:grid"
        aria-hidden="true"
      >
        <span>Élève</span>
        <span>Inscrit le</span>
        <span>Origine</span>
      </div>
      <ul aria-label={`Élèves de l’offre ${offre.nom}`} className="grid">
        {participants.map((p) => (
          <li
            key={p.id}
            // Au téléphone, la colonne de droite ne prend pas plus de 45 % de la ligne : une origine longue (« Donné à la
            // main · 1 groupe sur 2 ») passe sur deux lignes au lieu de tronquer le nom de l'élève.
            className="relative grid grid-cols-[minmax(0,1fr)_fit-content(45%)] items-center gap-x-4 gap-y-1 border-b border-line px-4 py-2.5 last:border-b-0 hover:bg-hover @min-[640px]:grid-cols-[minmax(0,1fr)_128px_128px]"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <Avatar aria-hidden="true" className="size-[30px] flex-none">
                <AvatarFallback className={cn("text-[0.71875rem]", teinteAvatar(p.nom))}>{initiales(p.nom)}</AvatarFallback>
              </Avatar>
              <div className="grid min-w-0">
                <Link
                  href={`/admin/eleves/${p.id}`}
                  className="truncate text-sm font-medium transition-colors after:absolute after:inset-0 hover:text-accent-text"
                >
                  {p.nom}
                </Link>
                <span className="texte-meta truncate text-ink-3">{p.email}</span>
              </div>
            </div>
            <span className="grid justify-items-end text-right @min-[640px]:contents">
              <span className="@min-[640px]:text-left">
                <span className="sr-only">Inscrit le </span>
                <span className="donnee text-ink-2">{dateColonne(p.inscritLe)}</span>
              </span>
              <span className="texte-meta text-ink-3 @min-[640px]:text-left @min-[640px]:text-ink-2">
                <span className="sr-only">Origine{FINE}: </span>
                {p.origines.map((o) => ORIGINE[o]).join(", ")}
                {/* Insécable : la remarque passe entière à la ligne (« Donné à la main · » puis « 1 groupe sur 2 »). */}
                {p.tags < total ? `${INSECABLE}· ${p.tags}${INSECABLE}groupe${p.tags > 1 ? "s" : ""}${INSECABLE}sur${INSECABLE}${total}` : ""}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
