import "server-only";
import { prisma } from "@/lib/db";
import { partiesParis } from "@/lib/heure-paris";
import { type Cellule, csv } from "@/lib/qualiopi/documents/csv";
import { aujourdhuiIso, jourCourt, nomFichier } from "@/lib/qualiopi/documents/format";
import { pdfGrilleJury } from "@/lib/qualiopi/documents/grille-jury";
import { contexteGrilleJury } from "@/lib/qualiopi/documents/grille-jury-donnees";
import { calculerGrille, estValeurNote, libelleDecisionCourt, noteMax, type ValeurNote } from "@/lib/qualiopi/jury/calcul";
import { baremeInstantane, instantaneDepuisGrille, lireInstantane, SELECTION_GRILLE_SOURCE } from "@/lib/qualiopi/jury/instantane";
import { LIBELLES_STATUT_PASSAGE } from "@/lib/validations/jury";

// Pièces des épreuves de certification avec jury (administration seulement) : le tableau des résultats d'une épreuve
// (route /api/qualiopi/epreuves/<id>/resultats et dossier d'audit) et, pour le dossier d'audit d'une session
// (lib/qualiopi/dossier.ts), un dossier jury/<épreuve>/ par épreuve avec ce tableau et la grille PDF de chaque passage
// gelé. Les scores ne sont écrits que pour une grille gelée : une grille en cours de notation n'est pas un résultat.

const date = (d: Date | null | undefined) => (d ? jourCourt(d) : "");
const heureCsv = (d: Date | null | undefined) => (d ? partiesParis(d).heure : "");
const dateHeure = (d: Date | null | undefined) => (d ? `${jourCourt(d)} ${partiesParis(d).heure}` : "");

async function lireEpreuve(epreuveId: string) {
  return prisma.epreuveCertification.findUnique({
    where: { id: epreuveId },
    select: {
      id: true,
      intitule: true,
      instantane: true,
      grille: { select: SELECTION_GRILLE_SOURCE },
      session: { select: { nom: true } },
      passages: {
        orderBy: [{ debut: { sort: "asc", nulls: "last" } }, { inscription: { user: { name: "asc" } } }],
        select: {
          id: true,
          debut: true,
          fin: true,
          statut: true,
          invitationEnvoyeeLe: true,
          livrableRecuLe: true,
          figeLe: true,
          contenuEmpreinte: true,
          scoreTotal: true,
          scoreMax: true,
          competencesValidees: true,
          competencesTotal: true,
          decision: true,
          candidatSigneLe: true,
          inscription: { select: { user: { select: { name: true, email: true } } } },
          jures: { orderBy: { createdAt: "asc" }, select: { nomSigne: true, signeLe: true, user: { select: { name: true } } } },
          notes: { select: { critereId: true, valeur: true } },
        },
      },
    },
  });
}

type EpreuveLue = NonNullable<Awaited<ReturnType<typeof lireEpreuve>>>;

// Copie figée de la grille, sinon la grille vivante (aucune note encore). Copie illisible : la grille vivante, pour que
// le tableau sorte quand même (les scores scellés restent ceux du passage).
function grilleDe(e: EpreuveLue) {
  return (e.instantane == null ? null : lireInstantane(e.instantane)) ?? instantaneDepuisGrille(e.grille);
}

const titreEpreuve = (e: EpreuveLue) => e.intitule?.trim() || grilleDe(e).titre;

function tableauResultats(e: EpreuveLue): string {
  const grille = grilleDe(e);
  const bareme = baremeInstantane(grille);
  const titre = titreEpreuve(e);
  const lignes: Cellule[][] = e.passages.map((p) => {
    const gele = Boolean(p.figeLe);
    const notes: Record<string, ValeurNote | null> = {};
    for (const n of p.notes) notes[n.critereId] = estValeurNote(n.valeur) ? n.valeur : null;
    const calcul = gele ? calculerGrille(grille.competences, notes, bareme) : null;
    return [
      e.session.nom,
      titre,
      date(p.debut),
      heureCsv(p.debut),
      heureCsv(p.fin),
      p.inscription.user.name,
      p.inscription.user.email,
      p.jures.map((j) => `${j.nomSigne ?? j.user.name}${j.signeLe ? `, signé le ${dateHeure(j.signeLe)}` : ""}`).join(" ; "),
      LIBELLES_STATUT_PASSAGE[p.statut],
      dateHeure(p.invitationEnvoyeeLe),
      date(p.livrableRecuLe),
      gele ? p.scoreTotal : null,
      gele ? p.scoreMax : null,
      gele && p.competencesValidees !== null ? `${p.competencesValidees} sur ${p.competencesTotal}` : "",
      gele && p.decision ? libelleDecisionCourt(p.decision, bareme.objet) : "",
      dateHeure(p.figeLe),
      dateHeure(p.candidatSigneLe),
      gele ? p.contenuEmpreinte : "",
      ...grille.competences.map((c) => calcul?.competences.find((r) => r.id === c.id)?.score ?? null),
    ];
  });
  return csv(
    [
      "Session",
      "Épreuve",
      "Date",
      "Début",
      "Fin",
      "Candidat",
      "Adresse e-mail",
      "Jurés",
      "Statut",
      "Invitation envoyée le",
      "Livrable reçu le",
      "Score",
      "Sur",
      "Compétences validées",
      "Décision",
      "Grille signée le",
      "Candidat signé le",
      "Empreinte du contenu signé (SHA-256)",
      ...grille.competences.map((c) => `${c.code} (sur ${noteMax(bareme.echelle) * c.criteres.length})`),
    ],
    lignes,
  );
}

// Tableau des résultats d'une épreuve (CSV pour tableur), ou null si l'épreuve n'existe pas
export async function resultatsEpreuve(epreuveId: string, maintenant = new Date()): Promise<{ contenu: string; fichier: string } | null> {
  const e = await lireEpreuve(epreuveId);
  if (!e) return null;
  return { contenu: tableauResultats(e), fichier: `${nomFichier("resultats", titreEpreuve(e), e.session.nom, aujourdhuiIso(maintenant))}.csv` };
}

export type PieceJury = { chemin: string; pdf: Buffer } | { chemin: string; texte: string };

// Pièces du jury pour le dossier d'audit d'une session : chemins relatifs à la racine du dossier, et les lignes du
// LISEZMOI qui les décrivent (vides sans épreuve)
export async function piecesJuryDeSession(sessionId: string, maintenant = new Date()): Promise<{ fichiers: PieceJury[]; lisezmoi: string[] }> {
  const ids = await prisma.epreuveCertification.findMany({ where: { sessionId }, orderBy: { createdAt: "asc" }, select: { id: true } });
  const fichiers: PieceJury[] = [];
  const contenu: string[] = [];
  const dossiersPris = new Set<string>();
  let grillesTotal = 0;

  for (const { id } of ids) {
    const e = await lireEpreuve(id);
    if (!e) continue;
    const titre = titreEpreuve(e);
    let dossier = nomFichier(titre) || "epreuve";
    if (dossiersPris.has(dossier)) dossier = `${dossier}-${e.id.slice(-6)}`;
    dossiersPris.add(dossier);
    fichiers.push({ chemin: `jury/${dossier}/resultats.csv`, texte: tableauResultats(e) });

    const nomsPris = new Set<string>();
    let grilles = 0;
    for (const p of e.passages.filter((x) => x.figeLe)) {
      const lu = await contexteGrilleJury(p.id);
      if (!lu.ok) {
        console.error(`[jury] grille non jointe au dossier d'audit (${p.id}, ${lu.raison})`);
        continue;
      }
      let nom = nomFichier(p.inscription.user.name) || "candidat";
      if (nomsPris.has(nom)) nom = `${nom}-${p.id.slice(-6)}`;
      nomsPris.add(nom);
      const { buffer } = await pdfGrilleJury(lu.ctx, maintenant);
      fichiers.push({ chemin: `jury/${dossier}/grilles/${nom}.pdf`, pdf: buffer });
      grilles += 1;
    }
    grillesTotal += grilles;
    const absents = e.passages.filter((p) => p.statut === "ABSENT").length;
    contenu.push(
      `  jury/${dossier}/ : ${titre}, ${e.passages.length} ${e.passages.length > 1 ? "passages" : "passage"}, ${grilles} ${grilles > 1 ? "grilles signées" : "grille signée"}${absents ? `, ${absents} ${absents > 1 ? "absents" : "absent"}` : ""}`,
    );
  }

  if (!fichiers.length) return { fichiers, lisezmoi: [] };
  return {
    fichiers,
    lisezmoi: [
      "jury/<épreuve>/",
      `  Épreuves de certification avec jury de la session (${contenu.length}) et leurs résultats (${grillesTotal} ${grillesTotal > 1 ? "grilles signées" : "grille signée"}).`,
      "  resultats.csv : une ligne par candidat (date et horaire du passage, jurés et leurs signatures, statut, invitation, livrable reçu, score, compétences validées, décision, dates de signature, empreinte du contenu signé, score de chaque compétence).",
      "  grilles/<candidat>.pdf : grille d'évaluation de chaque passage jugé (notes et observations par critère, score et état de chaque compétence, décision, commentaire du jury, signatures des évaluateurs et du candidat, mention du certificateur).",
      "  Indicateurs 3 (taux d'obtention des certifications et des blocs), 11 (évaluation de l'atteinte des objectifs) et 16 (présentation à la certification selon les exigences du certificateur).",
      ...contenu,
    ],
  };
}
