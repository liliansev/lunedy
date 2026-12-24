import { ArrowLeft, ChevronDown } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { type ReactNode, Suspense } from "react";
import { EntetePage } from "@/components/admin/entete-page";
import { type EpreuveVue, OngletJury, type PassageVue } from "@/components/admin/qualiopi/jury/onglet-jury";
import { type CreneauLigne, Emargement } from "@/components/admin/qualiopi/sessions/emargement";
import { SectionFacturation } from "@/components/admin/qualiopi/sessions/facturation";
import { alerteSansSalle, momentCreneau, versSallesLigne } from "@/components/admin/qualiopi/sessions/reunions-creneau";
import { MenuSession } from "@/components/admin/qualiopi/sessions/fenetre-session";
import {
  heure,
  heures as ecrireHeures,
  jourAvecAnnee,
  jourCourt,
  jourSemaine,
  periode,
  phraseOuverture,
  plageHoraire,
} from "@/components/admin/qualiopi/sessions/format";
import { OngletsSession } from "@/components/admin/qualiopi/sessions/onglets";
import { SectionDocuments, SectionEvaluations, SectionSatisfaction, SectionSuivi } from "@/components/admin/qualiopi/sessions/sections";
import { SqueletteSession } from "@/components/admin/qualiopi/sessions/squelettes";
import { type LigneStagiaire, ListeStagiaires } from "@/components/admin/qualiopi/sessions/stagiaires";
import { auJourPres, ilYa } from "@/lib/date-relative";
import { prisma } from "@/lib/db";
import { adresseSansEnvoi } from "@/lib/email";
import { facturationSession } from "@/lib/facturation";
import { partiesParis } from "@/lib/heure-paris";
import { lireReglagesQualiopi } from "@/lib/qualiopi/organisme";
import { type EpreuveSession, epreuvesDeSession, grillesProposees, juresChoix, type PassageAdmin } from "@/lib/qualiopi/jury/epreuves";
import { detailSession, formateursChoix, formationsChoix, livesChoix, satisfactionDe } from "@/lib/qualiopi/sessions";
import { stagiairesSansActivite } from "@/lib/qualiopi/suivi";
import { exigerAdmin, utilisateurCourant } from "@/lib/session";
import { FINE, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { premier } from "@/lib/validations/eleves";
import { LIBELLES_MODALITE, modeleConvention } from "@/lib/validations/qualiopi";

export async function generateMetadata({ params }: PageProps<"/admin/sessions/[id]">): Promise<Metadata> {
  const utilisateur = await utilisateurCourant();
  if (utilisateur?.role !== "ADMIN") return { title: "Session" };
  const { id } = await params;
  const session = await prisma.sessionFormation.findUnique({ where: { id }, select: { nom: true } });
  if (!session) notFound();
  return { title: `${session.nom} · Session` };
}

// Pastilles des questionnaires d'un stagiaire : un mot par questionnaire attendu
const PASTILLE = {
  BESOINS: "Besoins",
  EVALUATION: { ENTREE: "Entrée", SORTIE: "Sortie" },
  SATISFACTION_CHAUD: "À chaud",
  SATISFACTION_FROID: "À froid",
} as const;

// Valeur de l'en-tête qui porte un lien : la ligne tronque, et rognerait la zone de toucher du lien ; elle est rembourrée au doigt.
const DD_LIEN = "min-w-0 truncate pointer-coarse:-my-3.5 pointer-coarse:py-3.5";
const ONGLETS = ["stagiaires", "emargement", "jury", "suivi", "evaluations", "satisfaction", "documents", "facturation"] as const;

// Une ligne du planning du jury, textes écrits ici en heure de Paris ; `aVenir` lu après connection()
function vuePassage(p: PassageAdmin, maintenant: Date): PassageVue {
  const debut = p.debut ? partiesParis(p.debut) : null;
  return {
    id: p.id,
    nom: p.nom,
    email: p.email,
    fictif: adresseSansEnvoi(p.email),
    abandon: p.abandon,
    rang: p.rang,
    jour: debut?.jour ?? null,
    jourLibelle: p.debut ? jourSemaine(p.debut) : null,
    debut: debut?.heure ?? null,
    fin: p.fin ? partiesParis(p.fin).heure : null,
    statut: p.statut,
    reporteDepuis: p.reporteDepuis ? `${jourAvecAnnee(p.reporteDepuis)} à ${heure(p.reporteDepuis)}` : null,
    invitation: p.invitationEnvoyeeLe ? `le ${jourCourt(p.invitationEnvoyeeLe)}` : null,
    livrable: p.livrableRecuLe !== null,
    livrableLe: p.livrableRecuLe ? `Reçu le ${jourCourt(p.livrableRecuLe)}` : null,
    fige: p.figeLe !== null,
    figeLe: p.figeLe ? `le ${jourCourt(p.figeLe)}` : null,
    resultat: p.resultat
      ? {
          score: `${p.resultat.scoreTotal}/${p.resultat.scoreMax}`,
          competences: `${p.resultat.competencesValidees}/${p.resultat.competencesTotal}`,
          decision: p.resultat.decision,
        }
      : null,
    candidatSigne: p.candidatSigneLe !== null,
    notesSaisies: p.notesSaisies,
    aVenir: p.debut !== null && p.debut > maintenant,
    jures: p.jures.map((j) => ({ userId: j.userId, nom: j.nom, role: j.role, signe: j.signeLe !== null })),
  };
}

function vueEpreuve(e: EpreuveSession, inscrits: string[], maintenant: Date): EpreuveVue {
  const dans = new Set(e.passages.map((p) => p.inscriptionId));
  return {
    id: e.id,
    titre: e.titre,
    grille: e.grille,
    modalite: e.modalite,
    lieu: e.lieu,
    lienVisio: e.lienVisio,
    dureePresentationMin: e.dureePresentationMin,
    dureeQuestionsMin: e.dureeQuestionsMin,
    dureeCreneauMin: e.dureeCreneauMin,
    transitionMin: e.transitionMin,
    figee: e.figee,
    passages: e.passages.map((p) => vuePassage(p, maintenant)),
    manquants: inscrits.filter((id) => !dans.has(id)).length,
    invitations: Object.fromEntries(e.invitations.map((i) => [i.userId, `le ${jourCourt(i.le)}`])),
    valeurs: {
      grilleId: e.grille.id,
      intitule: e.intitule ?? "",
      modalite: e.modalite,
      lieu: e.lieu ?? "",
      lienVisio: e.lienVisio ?? "",
      dureePresentationMin: e.dureePresentationMin,
      dureeQuestionsMin: e.dureeQuestionsMin,
    },
  };
}

const leJour = (d: Date | null) => (d ? `le ${jourAvecAnnee(d)}` : null);

export default function PageSession({ params, searchParams }: PageProps<"/admin/sessions/[id]">) {
  return (
    <main className="grid grid-cols-1 mx-auto w-full max-w-page-fiche content-start gap-5 px-4 py-contenu max-sm:gap-3 sm:px-5">
      <Link href="/admin/sessions" className="cible-tactile relative inline-flex w-fit items-center gap-2 text-sm text-ink-2 transition-colors hover:text-ink">
        <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
        Sessions
      </Link>
      <Suspense fallback={<SqueletteSession />}>
        <Session params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

// Repères de la session : en ligne sous le titre sur ordinateur, repliés sous la ligne de résumé au téléphone
function Reperes({ s, className }: { s: NonNullable<Awaited<ReturnType<typeof detailSession>>>; className: string }) {
  const lignes: { libelle: string; valeur: ReactNode; lien?: boolean }[] = [
    {
      libelle: "Formation",
      lien: true,
      valeur: (
        <Link href={`/admin/formations/${s.formation.id}`} className="relative cible-tactile text-ink-2 transition-colors hover:text-ink hover:underline">
          {typographie(s.formation.titre)}
        </Link>
      ),
    },
  ];
  if (s.dureeHeures !== null) lignes.push({ libelle: "Durée prévue", valeur: ecrireHeures(s.dureeHeures) });
  if (s.lieu) lignes.push({ libelle: "Lieu", valeur: typographie(s.lieu) });
  if (s.horaires) lignes.push({ libelle: "Horaires", valeur: typographie(s.horaires) });
  if (s.formateurs.length)
    lignes.push({
      libelle: s.formateurs.length > 1 ? "Formateurs" : "Formateur",
      valeur: s.formateurs.map((f) => (f.referent && s.formateurs.length > 1 ? `${f.nom} (référent)` : f.nom)).join(", "),
    });
  else if (s.formateurNom) lignes.push({ libelle: "Formateur", valeur: s.formateurNom });
  if (s.lienVisio)
    lignes.push({
      libelle: "Classe virtuelle",
      lien: true,
      valeur: (
        <a href={s.lienVisio} target="_blank" rel="noopener noreferrer" className="relative cible-tactile text-accent-text hover:underline">
          {new URL(s.lienVisio).host}
          <span className="sr-only"> (nouvel onglet)</span>
        </a>
      ),
    });
  return (
    <dl className={cn("texte-meta text-ink-3", className)}>
      {lignes.map((l) => (
        <div key={l.libelle} className="flex min-w-0 gap-1.5">
          <dt className="flex-none">{l.libelle}</dt>
          <dd className={l.lien ? DD_LIEN : "min-w-0 text-ink-2"}>{l.valeur}</dd>
        </div>
      ))}
      {s.notes ? (
        <div className="flex min-w-0 basis-full gap-1.5">
          <dt>Notes</dt>
          <dd className="min-w-0 whitespace-pre-line text-ink-2">{typographie(s.notes)}</dd>
        </div>
      ) : null}
    </dl>
  );
}

async function Session({ params, searchParams }: PageProps<"/admin/sessions/[id]">) {
  await exigerAdmin();
  await connection();
  const [{ id }, recherche] = await Promise.all([params, searchParams]);
  const [s, formations, lives, aRelancer, comptes, epreuves, grilles, jures, facturation, { fenetre, organisme }] = await Promise.all([
    detailSession(id),
    formationsChoix(),
    livesChoix(),
    stagiairesSansActivite(id),
    formateursChoix(),
    epreuvesDeSession(id),
    grillesProposees(id),
    juresChoix(),
    facturationSession(id),
    lireReglagesQualiopi(),
  ]);
  if (!s) notFound();
  // Choix des formateurs : les comptes FORMATEUR et ADMIN, plus ceux déjà confiés (même s'ils ont perdu ce rôle, pour les retirer)
  const formateurs = [
    ...comptes.map((c) => ({ id: c.id, nom: c.name, email: c.email, admin: c.role === "ADMIN" })),
    ...s.formateurs.filter((f) => !comptes.some((c) => c.id === f.id)),
  ];
  const maintenant = new Date();
  const jour = (d: Date | null) => (d ? partiesParis(d).jour : null);

  const lignes: LigneStagiaire[] = s.stagiaires.map((st) => ({
    id: st.id,
    userId: st.user.id,
    nom: st.user.name,
    email: st.user.email,
    statut: st.statut,
    financement: st.financement,
    numeroDossier: st.numeroDossier,
    entreprise: st.entreprise,
    entreeLe: jour(st.entreeLe),
    sortieLe: jour(st.sortieLe),
    motifSortie: st.motifSortie,
    besoinsAdaptation: st.besoinsAdaptation,
    heuresSaisies: st.heuresSaisies,
    heuresCalculees: st.heures ? Math.round((st.heures.distanceSecondes + st.heures.creneauxSecondes) / 900) / 4 : null,
    heures: st.heures?.heures ?? null,
    saisie: st.heures?.saisie ?? false,
    progression: st.progression,
    derniereActivite: st.derniereActivite ? `Activité ${ilYa(st.derniereActivite, maintenant, { precise: !auJourPres(st.derniereActivite) })}` : null,
    accesActif: st.accesActif,
    questionnaires: st.questionnaires.map((q) => ({
      cle: `${q.type}-${q.moment}`,
      libelle: q.type === "EVALUATION" ? PASTILLE.EVALUATION[q.moment === "SORTIE" ? "SORTIE" : "ENTREE"] : PASTILLE[q.type],
      rempli: q.rempli,
    })),
    typeStagiaire: st.typeStagiaire,
    tarifCentimes: st.tarifCentimes,
    entrepriseSiret: st.entrepriseSiret,
    entrepriseAdresse: st.entrepriseAdresse,
    entrepriseContact: st.entrepriseContact,
    modele: modeleConvention(st),
    conventionEditeeLe: st.conventionEditeeLe ? `le ${jourAvecAnnee(st.conventionEditeeLe)}` : null,
    signature: st.signature
      ? {
          id: st.signature.id,
          modele: st.signature.modele === "contrat" ? "contrat" : "convention",
          statut: st.signature.statut,
          nom: st.signature.signataireNom,
          email: st.signature.signataireEmail,
          envoyeLe: leJour(st.signature.envoyeLe),
          relanceLe: leJour(st.signature.relanceLe),
          consulteLe: leJour(st.signature.consulteLe),
          clientSigneLe: leJour(st.signature.clientSigneLe),
          organismeSigneLe: leJour(st.signature.organismeSigneLe),
        }
      : null,
    convocationEnvoyeeLe: st.convocationEnvoyeeLe ? `le ${jourAvecAnnee(st.convocationEnvoyeeLe)}` : null,
  }));

  const creneaux: CreneauLigne[] = s.creneaux.map((c) => {
    const p = partiesParis(c.debut);
    return {
      id: c.id,
      jour: jourSemaine(c.debut),
      plage: plageHoraire(c.debut, c.fin),
      intitule: c.intitule,
      live: c.evenement?.titre ?? null,
      formateurs: c.signaturesFormateur.map((f) => ({ id: f.id, nom: f.nom, le: `${jourAvecAnnee(f.le)} à ${heure(f.le)}` })),
      formateursRestants: c.formateursRestants,
      formateursComplet: c.formateursComplet,
      ouverture: phraseOuverture(c, fenetre),
      nonAttendus: c.nonAttendus,
      absences: c.absences,
      commence: c.debut <= maintenant,
      signatures: c.signatures,
      moment: momentCreneau(c, maintenant),
      salles: versSallesLigne(c.salles),
      alertes: [
        ...c.conflits.map(
          (x) => `${x.formateur} a un autre créneau au même moment${FINE}: ${typographie(x.session)}, ${jourSemaine(x.debut)}, ${plageHoraire(x.debut, x.fin)}`,
        ),
        ...(c.fin > maintenant
          ? alerteSansSalle(
              c.salles,
              s.stagiaires.filter((st) => st.statut !== "ABANDON" && !c.nonAttendus.includes(st.id)).map((st) => ({ id: st.id, nom: st.user.name })),
            )
          : []),
      ],
      valeurs: {
        jour: p.jour,
        debut: p.heure,
        fin: partiesParis(c.fin).heure,
        intitule: c.intitule ?? "",
        evenementId: c.evenement?.id ?? "",
        formateursIds: c.formateurs.map((f) => f.id),
        salles: c.sallesPropres,
      },
    };
  });

  const debut = partiesParis(s.debut);
  const fin = partiesParis(s.fin);
  const valeursSession = {
    formationId: s.formation.id,
    nom: s.nom,
    jourDebut: debut.jour,
    heureDebut: debut.heure,
    jourFin: fin.jour,
    heureFin: fin.heure,
    modalite: s.modalite,
    lieu: s.lieu ?? "",
    dureeHeures: s.dureeHeures === null ? "" : String(s.dureeHeures).replace(".", ","),
    formateurNom: s.formateurNom ?? "",
    formateursIds: s.formateurs.map((f) => f.id),
    referentsIds: s.formateurs.filter((f) => f.referent).map((f) => f.id),
    horaires: s.horaires ?? "",
    lienVisio: s.lienVisio ?? "",
    notes: s.notes ?? "",
  };

  const nomsFormateurs = s.formateurs.length ? s.formateurs.map((f) => f.nom).join(", ") : s.formateurNom;
  const demande = premier(recherche.onglet);
  const initial = ONGLETS.find((o) => o === demande) ?? "stagiaires";
  const satisfaction = satisfactionDe(s.stagiaires);
  // Compteur d'Émargement : ce qui attend (créneau commencé que le formateur n'a pas signé), comme Suivi
  const aSigner = s.creneaux.filter((c) => !c.formateursComplet && c.debut <= maintenant).length;
  // Jury : les inscrits (sans les abandons) que chaque épreuve n'a pas encore, et les passages qui attendent un horaire
  const inscritsActifs = s.stagiaires.filter((st) => st.statut !== "ABANDON").map((st) => st.id);
  const vuesEpreuves = epreuves.map((e) => vueEpreuve(e, inscritsActifs, maintenant));
  const sansHoraire = epreuves.reduce((n, e) => n + e.passages.filter((p) => !p.debut && !p.figeLe && !p.abandon && p.statut !== "ABSENT").length, 0);

  return (
    <>
      <EntetePage
        titre={typographie(s.nom)}
        description={<span className="@max-[559px]:hidden">{`${periode(s.debut, s.fin)} · ${LIBELLES_MODALITE[s.modalite]}`}</span>}
        menu={<MenuSession id={s.id} nom={s.nom} valeurs={valeursSession} formations={formations} formateurs={formateurs} />}
      />
      {/* Au téléphone, l'essentiel sur une ligne ; toucher la ligne ouvre le reste */}
      <details className="group/reperes -mt-4 @min-[560px]:hidden">
        <summary className="texte-meta flex min-h-11 cursor-pointer list-none items-center gap-2 text-ink-2 [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 truncate">
            {[periode(s.debut, s.fin), LIBELLES_MODALITE[s.modalite], s.dureeHeures === null ? null : ecrireHeures(s.dureeHeures), nomsFormateurs]
              .filter(Boolean)
              .join(" · ")}
          </span>
          <span className="sr-only">, détails de la session</span>
          <ChevronDown className="size-4 flex-none text-ink-3 transition-transform group-open/reperes:rotate-180" strokeWidth={1.75} aria-hidden="true" />
        </summary>
        <Reperes s={s} className="grid gap-2 pb-2" />
      </details>
      <Reperes s={s} className="-mt-2 flex flex-wrap gap-x-5 gap-y-1 @max-[559px]:hidden" />

      <OngletsSession
        initial={initial}
        onglets={[
          {
            cle: "stagiaires",
            libelle: "Stagiaires",
            compteur: lignes.length,
            contenu: (
              <ListeStagiaires
                sessionId={s.id}
                lignes={lignes}
                representant={{ nom: organisme.representantNom ?? "", qualite: organisme.representantQualite ?? "" }}
                ouvrir={premier(recherche.inscription) ?? null}
              />
            ),
          },
          {
            cle: "emargement",
            libelle: "Émargement",
            point: aSigner > 0,
            pointLu: `${aSigner} à signer`,
            contenu: (
              <Emargement
                sessionId={s.id}
                creneaux={creneaux}
                stagiaires={s.stagiaires.map((st) => ({
                  id: st.id,
                  nom: st.user.name,
                  actif: st.statut !== "ABANDON",
                  signatures: Object.fromEntries(Object.entries(st.signatures).map(([c, d]) => [c, heure(d)])),
                }))}
                lives={lives.map((l) => ({ id: l.id, libelle: `${jourAvecAnnee(l.debut)} · ${l.titre}` }))}
                formateurs={s.formateurs}
                formateurParDefaut={s.formateurNom ?? ""}
                jourParDefaut={partiesParis(s.debut > maintenant ? s.debut : maintenant).jour}
              />
            ),
          },
          {
            cle: "jury",
            libelle: "Jury",
            point: sansHoraire > 0,
            pointLu: `${sansHoraire} sans horaire`,
            contenu: (
              <OngletJury
                sessionId={s.id}
                epreuves={vuesEpreuves}
                grilles={grilles}
                jures={jures}
                jourParDefaut={partiesParis(s.fin > maintenant ? s.fin : maintenant).jour}
              />
            ),
          },
          {
            cle: "bilan",
            libelle: "Bilan",
            sous: [
              { cle: "evaluations", libelle: "Évaluations", contenu: <SectionEvaluations stagiaires={s.stagiaires} /> },
              { cle: "satisfaction", libelle: "Satisfaction", contenu: <SectionSatisfaction blocs={satisfaction} /> },
            ],
          },
          {
            cle: "dossier",
            libelle: "Dossier",
            point: aRelancer.length > 0,
            pointLu: `${aRelancer.length} à relancer`,
            sous: [
              {
                cle: "documents",
                libelle: "Documents",
                contenu: (
                  <SectionDocuments
                    sessionId={s.id}
                    stagiaires={s.stagiaires.map((st) => ({
                      id: st.id,
                      nom: st.user.name,
                      actif: st.statut !== "ABANDON",
                      modele: modeleConvention(st),
                      signature: st.signature?.statut ?? null,
                      tarifCentimes: st.tarifCentimes,
                      entreprise: st.entreprise,
                      financement: st.financement,
                    }))}
                  />
                ),
              },
              {
                cle: "facturation",
                libelle: "Facturation",
                contenu: <SectionFacturation sessionId={s.id} donnees={facturation} />,
              },
              {
                cle: "suivi",
                libelle: "Suivi",
                point: aRelancer.length > 0,
                pointLu: `${aRelancer.length} à relancer`,
                contenu: <SectionSuivi aRelancer={aRelancer} relances={s.relances} maintenant={maintenant} terminee={s.fin < maintenant} />,
              },
            ],
          },
        ]}
      />
    </>
  );
}
