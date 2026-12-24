import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { EntetePage } from "@/components/admin/entete-page";
import { type PassageAdminVue, SquelettePassage, VuePassage } from "@/components/admin/qualiopi/jury/vue-passage";
import type { TonEtat } from "@/components/etat";
import { heure, jourAvecAnnee, jourCourt, jourSemaine } from "@/components/admin/qualiopi/sessions/format";
import { prisma } from "@/lib/db";
import { calculerGrille, libelleCompetenceEcran, libelleDecisionEcran, libelleNote, type ValeurNote } from "@/lib/qualiopi/jury/calcul";
import { empreinteCourte } from "@/lib/qualiopi/jury/empreintes";
import { passageAdmin, type PassageVueAdmin } from "@/lib/qualiopi/jury/epreuves";
import { baremeInstantane, libelleCertification } from "@/lib/qualiopi/jury/instantane";
import { exigerAdmin, utilisateurCourant } from "@/lib/session";
import { INSECABLE, typographie } from "@/lib/typographie";
import { LIBELLES_MODALITE_EPREUVE, LIBELLES_STATUT_PASSAGE } from "@/lib/validations/jury";

// Vue d'administration d'un passage d'épreuve de certification : la grille en lecture seule, les signatures et la
// réouverture (motif obligatoire). On y arrive depuis le planning de l'onglet Jury d'une session.

export async function generateMetadata({ params }: PageProps<"/admin/jury/passages/[id]">): Promise<Metadata> {
  const utilisateur = await utilisateurCourant();
  if (utilisateur?.role !== "ADMIN") return { title: "Passage" };
  const { id } = await params;
  const p =
    id.length <= 40
      ? await prisma.passageEpreuve.findUnique({ where: { id }, select: { inscription: { select: { user: { select: { name: true } } } } } })
      : null;
  if (!p) notFound();
  return { title: `${p.inscription.user.name} · Épreuve` };
}

export default function PagePassage({ params }: PageProps<"/admin/jury/passages/[id]">) {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-5 px-4 py-contenu sm:px-5">
      <Suspense fallback={<SquelettePassage />}>
        <Passage params={params} />
      </Suspense>
    </main>
  );
}

const ROLE_SIGNATAIRE = { ADMIN: "Juré · équipe", FORMATEUR: "Juré · formateur", JURY: "Juré extérieur", ELEVE: "Juré" } as const;
const signeLe = (d: Date | null) => (d ? `le ${jourAvecAnnee(d)} à ${heure(d)}` : null);

function statutLisible(p: PassageVueAdmin, notes: number): { ton: TonEtat; texte: string; detail?: string } {
  if (p.figeLe) return { ton: "succes", texte: "Grille signée", detail: `le ${jourCourt(p.figeLe)}` };
  if (p.statut === "ABSENT") return { ton: "neutre", texte: "Absent" };
  if (notes) return { ton: "attention", texte: "Notation en cours" };
  return { ton: p.statut === "PLANIFIE" ? "creux" : "attention", texte: LIBELLES_STATUT_PASSAGE[p.statut] };
}

async function Passage({ params }: Pick<PageProps<"/admin/jury/passages/[id]">, "params">) {
  await exigerAdmin();
  await connection();
  const { id } = await params;
  if (id.length > 40) notFound();
  const p = await passageAdmin(id);
  if (!p) notFound();

  const valeurs: Record<string, ValeurNote | null> = Object.fromEntries(Object.entries(p.notes).map(([critere, n]) => [critere, n.valeur]));
  const bareme = baremeInstantane(p.grille);
  const calcul = calculerGrille(p.grille.competences, valeurs, bareme);
  const ton = (etat: string): TonEtat => (etat === "validee" ? "succes" : etat === "en_cours" ? "creux" : "attention");

  const vue: PassageAdminVue = {
    id: p.id,
    candidat: p.candidat.nom,
    abandon: p.candidat.abandon,
    quand: p.debut && p.fin ? `${jourSemaine(p.debut)} · ${heure(p.debut)} à${INSECABLE}${heure(p.fin)}` : null,
    statut: statutLisible(p, calcul.criteresNotes),
    certification: libelleCertification(p.grille.certification),
    bloc: p.grille.bloc.code || p.grille.bloc.intitule ? [p.grille.bloc.code, p.grille.bloc.intitule].filter(Boolean).join(" · ") : null,
    grilleFigee: p.grilleFigee,
    fige: p.figeLe !== null,
    competences: p.grille.competences.map((c) => {
      const r = calcul.competences.find((x) => x.id === c.id)!;
      return {
        id: c.id,
        code: c.code,
        intitule: c.intitule,
        score: r.score,
        max: r.max,
        seuil: r.seuil,
        etat: { ton: ton(r.etat), texte: libelleCompetenceEcran(r) },
        criteres: c.criteres.map((cr) => {
          const n = p.notes[cr.id];
          const valeur = n?.valeur ?? null;
          return {
            id: cr.id,
            texte: cr.texte,
            valeur,
            libelle: valeur !== null ? libelleNote(valeur, bareme.echelle) : null,
            observation: n?.observation ?? null,
            auto: p.autoEvaluation[cr.id] !== undefined ? libelleNote(p.autoEvaluation[cr.id], bareme.echelle) : null,
            par: n?.parNom ?? null,
          };
        }),
      };
    }),
    total: {
      score: calcul.scoreTotal,
      max: calcul.scoreMax,
      validees: calcul.competencesValidees,
      total: calcul.competencesTotal,
      complet: calcul.complet,
      decision: calcul.decision,
      libelle: libelleDecisionEcran(calcul, bareme.objet),
      notes: calcul.criteresNotes,
      criteres: calcul.criteresTotal,
    },
    synthese: p.synthese,
    signatures: [
      ...p.jures.map((j) => ({
        qui: j.nom,
        role: ROLE_SIGNATAIRE[j.role],
        signeLe: signeLe(j.signeLe),
        empreinte: j.empreinte ? empreinteCourte(j.empreinte) : null,
      })),
      {
        qui: p.candidat.nom,
        role: "Candidat",
        signeLe: signeLe(p.candidatSigneLe),
        empreinte: p.candidatEmpreinte ? empreinteCourte(p.candidatEmpreinte) : null,
      },
    ],
    contenuEmpreinte: p.contenuEmpreinte ? empreinteCourte(p.contenuEmpreinte) : null,
    reouvertures: p.reouvertures.map((r) => ({ le: `le ${jourAvecAnnee(r.le)} à ${heure(r.le)}`, motif: r.motif, par: r.par })),
    details: [
      { libelle: "Épreuve", valeur: typographie(p.epreuve.titre) },
      { libelle: "Session", valeur: typographie(p.session.nom) },
      ...(p.candidat.abandon ? [{ libelle: "Inscription", valeur: "a abandonné la formation" }] : []),
      {
        libelle: "Modalité",
        valeur: typographie(
          p.epreuve.modalite === "PRESENTIEL" && p.epreuve.lieu ? `En présentiel, ${p.epreuve.lieu}` : LIBELLES_MODALITE_EPREUVE[p.epreuve.modalite],
        ),
      },
      ...(p.reporteDepuis ? [{ libelle: "Prévu d’abord", valeur: `le ${jourAvecAnnee(p.reporteDepuis)} à ${heure(p.reporteDepuis)}` }] : []),
      { libelle: "Convocation", valeur: p.invitationEnvoyeeLe ? `envoyée le ${jourCourt(p.invitationEnvoyeeLe)}` : "pas encore envoyée" },
      { libelle: "Livrable", valeur: p.livrableRecuLe ? `reçu le ${jourCourt(p.livrableRecuLe)}` : "pas encore reçu" },
    ],
  };

  return (
    <>
      <Link
        href={`/admin/sessions/${p.session.id}?onglet=jury`}
        className="cible-tactile relative inline-flex w-fit items-center gap-2 text-sm text-ink-2 transition-colors hover:text-ink"
      >
        <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
        {typographie(p.session.nom)}
      </Link>
      <EntetePage titre={p.candidat.nom} description={vue.quand ?? "Sans horaire"} />
      <VuePassage passage={vue} />
    </>
  );
}
