import "server-only";
import { reunionsDuStagiaire } from "@/lib/qualiopi/salles";
import { strToU8, type Zippable, zipSync } from "fflate";
import { prisma } from "@/lib/db";
import { pdfAttestation } from "@/lib/qualiopi/documents/attestation";
import { pdfCertificat } from "@/lib/qualiopi/documents/certificat";
import { manquesConvention, modeleConvention, pdfConvention } from "@/lib/qualiopi/documents/convention";
import { documentEnSignature, documentsRemplaces } from "@/lib/qualiopi/signature-convention";
import { pdfConvocation } from "@/lib/qualiopi/documents/convocation";
import { lireReglagesQualiopi } from "@/lib/qualiopi/organisme";
import { type Cellule, csv } from "@/lib/qualiopi/documents/csv";
import { activiteParJour, contexteInscription, contexteSession, evaluationAcquis } from "@/lib/qualiopi/documents/donnees";
import { etatAbsence, formateursDuCreneau, pdfEmargement } from "@/lib/qualiopi/documents/emargement";
import { aujourdhuiIso, dureeTableur, euros, heure, jourCourt, jourCourtDate, jourLong, nomFichier } from "@/lib/qualiopi/documents/format";
import { partiesParis } from "@/lib/heure-paris";
import { pdfReleve } from "@/lib/qualiopi/documents/releve";
import { piecesJuryDeSession } from "@/lib/qualiopi/jury/dossier";
import { typographie } from "@/lib/typographie";
import { DOUZE_MOIS } from "@/lib/qualiopi/veille";
import { SANS_APERCU } from "@/lib/apercu";
import { etatDeveloppement } from "@/lib/qualiopi/echeances-entretiens";
import { LIBELLES_STATUT, LIBELLES_TYPE_DEVELOPPEMENT } from "@/components/admin/equipe/libelles-developpement";
import {
  LIBELLES_FINANCEMENT,
  LIBELLES_MODALITE,
  LIBELLES_QUESTIONNAIRE,
  LIBELLES_STATUT_INSCRIPTION,
  LIBELLES_TYPE_STAGIAIRE,
  type QuestionQuestionnaire,
  questionsQuestionnaireSchema,
  reponsesSchema,
  typeStagiaireDeduit,
} from "@/lib/validations/qualiopi";
import { urlApp } from "@/lib/organisme/contexte";

// Dossier d'audit d'une session (ZIP, administration seulement) : un dossier par stagiaire (certificat de réalisation si
// l'identité de l'organisme est complète, attestation de fin de formation si la formation est terminée, relevé de
// réalisation), la feuille d'émargement, les tableaux CSV (stagiaires et inscriptions, émargement, réponses aux
// questionnaires, temps passé par jour, réclamations), les épreuves de certification avec jury (résultats et grilles
// signées, lib/qualiopi/jury/dossier.ts) et un LISEZMOI qui relie chaque pièce aux indicateurs Qualiopi.

const OUI_NON = (v: boolean) => (v ? "Oui" : "Non");
const MOMENTS = { UNIQUE: "", ENTREE: "Entrée", SORTIE: "Sortie" } as const;
const STATUTS_RECLAMATION = { OUVERTE: "Ouverte", EN_COURS: "En cours", TRAITEE: "Traitée" } as const;
const STATUTS_AMELIORATION = { A_FAIRE: "À faire", EN_COURS: "En cours", FAITE: "Faite" } as const;
function categorie(i: { typeStagiaire: keyof typeof LIBELLES_TYPE_STAGIAIRE | null; financement: Parameters<typeof typeStagiaireDeduit>[0] }) {
  if (i.typeStagiaire) return LIBELLES_TYPE_STAGIAIRE[i.typeStagiaire];
  const d = typeStagiaireDeduit(i.financement);
  return d ? `${LIBELLES_TYPE_STAGIAIRE[d]} (déduit du financement)` : "À préciser";
}
const date = (d: Date | null | undefined) => (d ? jourCourt(d) : "");
// Heures « 09:30 », lues comme des heures par un tableur
const heureCsv = (d: Date) => partiesParis(d).heure;
const dateHeure = (d: Date | null | undefined) => (d ? `${jourCourt(d)} ${heureCsv(d)}` : "");

function texteReponse(q: QuestionQuestionnaire | undefined, valeur: unknown): string {
  if (valeur === undefined || valeur === null) return "";
  if (!q) return Array.isArray(valeur) ? valeur.join(", ") : String(valeur);
  if (q.type === "echelle") return typeof valeur === "number" ? `${valeur} / 5` : String(valeur);
  if (q.type === "texte") return String(valeur);
  const choix = Array.isArray(valeur) ? valeur : [valeur];
  return choix.map((c) => (typeof c === "number" ? (q.options[c] ?? String(c)) : String(c))).join(" ; ");
}

export async function dossierAudit(sessionId: string, maintenant = new Date()) {
  const ctxSession = await contexteSession(sessionId);
  if (!ctxSession) return null;
  const { session, organisme, manques } = ctxSession;
  const racine = nomFichier("dossier-audit", session.nom, aujourdhuiIso(maintenant));
  const fichiers: Zippable = {};
  // Les PDF sont déjà compressés : rangés tels quels
  const pdf = (chemin: string, buffer: Buffer) => {
    fichiers[`${racine}/${chemin}`] = [new Uint8Array(buffer), { level: 0 }];
  };
  const texte = (chemin: string, contenu: string) => {
    fichiers[`${racine}/${chemin}`] = strToU8(contenu);
  };

  const reglages = await lireReglagesQualiopi();
  const infosConvocation = { espace: new URL("/parcours", urlApp()).toString(), accueil: Boolean(reglages.livretMd || reglages.reglementMd) };
  const emargement = await pdfEmargement(ctxSession, maintenant);
  pdf(emargement.fichier, emargement.buffer);

  // ---------- Un dossier par stagiaire ----------
  const dossiersPris = new Set<string>();
  const lignesStagiaires: Cellule[][] = [];
  const lignesTemps: Cellule[][] = [];
  const contenuStagiaires: string[] = [];
  for (const inscrit of session.inscriptions) {
    const ctx = await contexteInscription(inscrit.id);
    if (!ctx) continue;
    let dossier = nomFichier(inscrit.user.name) || "stagiaire";
    if (dossiersPris.has(dossier)) dossier = `${dossier}-${inscrit.id.slice(-6)}`;
    dossiersPris.add(dossier);
    const pieces: string[] = [];

    // Convention envoyée à signer : le document figé et ses signatures, avec les exemplaires signés qu'il remplace
    const [enSignature, remplaces, signature] = await Promise.all([
      documentEnSignature(inscrit.id),
      documentsRemplaces(inscrit.id),
      prisma.signatureConvention.findFirst({ where: { inscriptionId: inscrit.id, active: true }, select: { statut: true, organismeSigneLe: true } }),
    ]);
    for (const d of [...(enSignature ? [enSignature] : []), ...remplaces]) pdf(`stagiaires/${dossier}/${d.fichier}`, d.buffer);
    if (enSignature)
      pieces.push(
        `${enSignature.modele === "contrat" ? "contrat de formation" : "convention de formation"}${signature?.statut === "COMPLETE" ? " avec signatures" : ", signatures en attente"}`,
      );
    if (remplaces.length) pieces.push(`${remplaces.length > 1 ? "exemplaires signés remplacés" : "exemplaire signé remplacé"}`);

    if (!manques.length) {
      const modele = enSignature ? null : modeleConvention(ctx.inscription);
      if (modele && !manquesConvention(ctx).length) {
        const convention = await pdfConvention(ctx, modele, maintenant);
        pdf(`stagiaires/${dossier}/${convention.fichier}`, convention.buffer);
        pieces.push(modele === "contrat" ? "contrat de formation" : "convention de formation");
      }
    }
    if (organisme.raisonSociale) {
      const convocation = await pdfConvocation(ctx, { ...infosConvocation, reunions: await reunionsDuStagiaire(ctx.inscription.id, new Date(0)) }, maintenant);
      pdf(`stagiaires/${dossier}/${convocation.fichier}`, convocation.buffer);
      pieces.push("convocation");
    }

    const jours = await activiteParJour(ctx);
    const releve = await pdfReleve(ctx, jours, maintenant);
    pdf(`stagiaires/${dossier}/${releve.fichier}`, releve.buffer);
    pieces.push("relevé de réalisation");
    if (!manques.length) {
      const certificat = await pdfCertificat(ctx, maintenant);
      pdf(`stagiaires/${dossier}/${certificat.fichier}`, certificat.buffer);
      pieces.push("certificat de réalisation");
      if (ctx.inscription.statut === "TERMINEE") {
        const attestation = await pdfAttestation(ctx, await evaluationAcquis(inscrit.id), maintenant);
        pdf(`stagiaires/${dossier}/${attestation.fichier}`, attestation.buffer);
        pieces.push("attestation de fin de formation");
      }
    }
    contenuStagiaires.push(`  stagiaires/${dossier}/ : ${inscrit.user.name}, ${pieces.join(", ")}`);

    const i = ctx.inscription;
    lignesStagiaires.push([
      i.user.name,
      i.user.email,
      LIBELLES_STATUT_INSCRIPTION[i.statut],
      LIBELLES_FINANCEMENT[i.financement],
      i.numeroDossier,
      i.entreprise,
      date(i.createdAt),
      date(i.entreeLe),
      date(i.sortieLe),
      i.motifSortie,
      i.besoinsAdaptation,
      date(i.reglementAccepteLe),
      ctx.heures.heures,
      OUI_NON(ctx.heures.saisie),
      dureeTableur(ctx.heures.distanceSecondes),
      ctx.heures.creneauxSignes,
      ctx.heures.creneauxTotal,
      dureeTableur(ctx.heures.creneauxSecondes),
      date(i.froidEnvoyeLe),
      categorie(i),
      i.tarifCentimes === null ? "" : euros(i.tarifCentimes),
      date(i.conventionEditeeLe),
      date(signature?.organismeSigneLe ?? null),
      date(i.convocationEnvoyeeLe),
    ]);
    for (const j of jours) {
      if (!j.secondes) continue;
      lignesTemps.push([
        i.user.name,
        i.user.email,
        jourCourtDate(j.jour),
        dureeTableur(j.secondes),
        j.secondes,
        j.lecons.map((l) => l.titre).join(" ; "),
        j.terminees.length,
        j.quiz.length,
      ]);
    }
  }

  texte(
    "stagiaires-et-inscriptions.csv",
    csv(
      [
        "Stagiaire",
        "Adresse e-mail",
        "Statut",
        "Financement",
        "N° de dossier",
        "Entreprise",
        "Inscrit le",
        "Entrée le",
        "Sortie le",
        "Motif de sortie",
        "Besoins d’adaptation",
        "Règlement et livret acceptés le",
        "Heures retenues",
        "Heures saisies par l’équipe",
        "Temps passé sur les leçons",
        "Créneaux signés",
        "Créneaux prévus",
        "Durée des créneaux signés",
        "Satisfaction à froid envoyée le",
        "Catégorie (bilan pédagogique et financier)",
        "Tarif TTC",
        "Convention ou contrat édité le",
        "Convention ou contrat signé des deux parties le",
        "Convocation envoyée le",
      ],
      lignesStagiaires,
    ),
  );
  texte(
    "temps-par-jour.csv",
    csv(["Stagiaire", "Adresse e-mail", "Jour", "Temps passé", "Secondes", "Leçons ouvertes", "Leçons terminées", "Quiz tentés"], lignesTemps),
  );

  // ---------- Émargement en tableau ----------
  const lignesEmargement: Cellule[][] = [];
  for (const c of session.creneaux) {
    const signatures = new Map(c.signatures.map((s) => [s.inscriptionId, s]));
    const absences = new Map(c.absences.map((a) => [a.inscriptionId, a]));
    const { signes, restants } = formateursDuCreneau(ctxSession, c);
    for (const i of session.inscriptions) {
      const s = signatures.get(i.id);
      lignesEmargement.push([
        date(c.debut),
        heureCsv(c.debut),
        heureCsv(c.fin),
        c.intitule ?? c.evenement?.titre ?? "",
        i.user.name,
        s ? "Présent" : etatAbsence(i, c, absences.get(i.id), maintenant),
        s ? "" : absences.get(i.id)?.motif,
        dateHeure(s?.signeLe),
        s ? (s.mode === "LIEN" ? "Lien ou QR code" : "Espace du stagiaire") : "",
        s?.empreinte,
        signes.map((f) => `${f.nomSigne} (${dateHeure(f.signeLe)})`).join(" ; "),
        restants.join(" ; "),
      ]);
    }
  }
  texte(
    "emargement.csv",
    csv(
      [
        "Date",
        "Début",
        "Fin",
        "Intitulé",
        "Stagiaire",
        "Présence",
        "Motif de l’absence",
        "Signé le",
        "Signé depuis",
        "Empreinte SHA-256",
        "Signatures des formateurs",
        "Formateurs sans signature",
      ],
      lignesEmargement,
    ),
  );

  // ---------- Questionnaires ----------
  const reponses = await prisma.reponseQuestionnaire.findMany({
    where: { inscription: { sessionId } },
    orderBy: [{ inscription: { user: { name: "asc" } } }, { createdAt: "asc" }],
    select: {
      moment: true,
      score: true,
      note: true,
      createdAt: true,
      reponses: true,
      inscription: { select: { user: { select: { name: true, email: true } } } },
      questionnaire: { select: { type: true, titre: true, questions: true } },
    },
  });
  const lignesReponses: Cellule[][] = [];
  for (const r of reponses) {
    const questions = questionsQuestionnaireSchema.safeParse(r.questionnaire.questions);
    const liste = questions.success ? questions.data : [];
    const valeurs = reponsesSchema.safeParse(r.reponses);
    const donnees: Record<string, unknown> = valeurs.success ? valeurs.data : {};
    const base: Cellule[] = [
      r.inscription.user.name,
      r.inscription.user.email,
      LIBELLES_QUESTIONNAIRE[r.questionnaire.type],
      r.questionnaire.titre,
      MOMENTS[r.moment],
      dateHeure(r.createdAt),
      r.score,
      r.note,
    ];
    const ids = liste.length ? liste.map((q) => q.id) : Object.keys(donnees);
    for (const id of ids) {
      const q = liste.find((x) => x.id === id);
      lignesReponses.push([...base, q?.intitule ?? id, texteReponse(q, donnees[id])]);
    }
    if (!ids.length) lignesReponses.push([...base, "", ""]);
  }
  texte(
    "reponses-questionnaires.csv",
    csv(
      ["Stagiaire", "Adresse e-mail", "Questionnaire", "Titre", "Moment", "Répondu le", "Score (%)", "Note de satisfaction (sur 5)", "Question", "Réponse"],
      lignesReponses,
    ),
  );

  // ---------- Réclamations de la session ----------
  const reclamations = await prisma.reclamation.findMany({
    where: { sessionId },
    orderBy: { createdAt: "asc" },
    select: {
      createdAt: true,
      origine: true,
      nom: true,
      email: true,
      objet: true,
      message: true,
      statut: true,
      reponse: true,
      traiteeLe: true,
      ameliorations: { select: { description: true, statut: true, echeance: true, realiseeLe: true } },
    },
  });
  texte(
    "reclamations.csv",
    csv(
      ["Déposée le", "Origine", "Nom", "Adresse e-mail", "Objet", "Message", "Statut", "Réponse", "Traitée le", "Actions d’amélioration"],
      reclamations.map((r) => [
        dateHeure(r.createdAt),
        r.origine,
        r.nom,
        r.email,
        r.objet,
        r.message,
        STATUTS_RECLAMATION[r.statut],
        r.reponse,
        date(r.traiteeLe),
        r.ameliorations
          .map(
            (a) =>
              `${a.description} (${STATUTS_AMELIORATION[a.statut]}${a.realiseeLe ? `, faite le ${date(a.realiseeLe)}` : a.echeance ? `, échéance ${date(a.echeance)}` : ""})`,
          )
          .join(" ; "),
      ]),
    ),
  );

  // ---------- Épreuves de certification avec jury (indicateurs 3, 11 et 16) ----------
  const jury = await piecesJuryDeSession(sessionId, maintenant);
  for (const f of jury.fichiers) {
    if ("pdf" in f) pdf(f.chemin, f.pdf);
    else texte(f.chemin, f.texte);
  }

  // ---------- Intervenants de la session (indicateur 21) ----------
  const intervenants = await prisma.user.findMany({
    where: { sessionsAnimees: { some: { sessionId } } },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      profilIntervenant: { select: { domaines: true, diplomes: true, experience: true, formation: true, lienCv: true } },
      evaluationsRecues: { orderBy: { date: "desc" }, select: { date: true, constat: true, auteur: true } },
    },
  });
  const satisfactions = await Promise.all(
    intervenants.map((i) =>
      prisma.reponseQuestionnaire.aggregate({
        _avg: { note: true },
        _count: { note: true },
        where: { note: { not: null }, questionnaire: { type: "SATISFACTION_CHAUD" }, inscription: { session: { formateurs: { some: { userId: i.id } } } } },
      }),
    ),
  );
  texte(
    "intervenants.csv",
    csv(
      [
        "Intervenant",
        "Adresse e-mail",
        "Rôle",
        "Domaines d’intervention",
        "Diplômes et certifications",
        "Expérience",
        "Formations suivies",
        "CV",
        "Satisfaction de ses stagiaires (sur 5, toutes sessions)",
        "Réponses",
        "Évaluations par l’organisme",
      ],
      intervenants.map((i, k) => [
        i.name,
        i.email,
        i.role === "ADMIN" ? "Administrateur" : "Formateur",
        i.profilIntervenant?.domaines ?? "",
        i.profilIntervenant?.diplomes ?? "",
        i.profilIntervenant?.experience ?? "",
        i.profilIntervenant?.formation ?? "",
        i.profilIntervenant?.lienCv ?? "",
        satisfactions[k]._avg.note === null ? "" : satisfactions[k]._avg.note.toFixed(1).replace(".", ","),
        satisfactions[k]._count.note,
        i.evaluationsRecues.map((e) => `${date(e.date)} (${e.auteur}) : ${e.constat}`).join(" ; "),
      ]),
    ),
  );

  // ---------- Journal de veille des 12 derniers mois (indicateurs 23 à 25) ----------
  const veille = await prisma.entreeVeille.findMany({
    where: { date: { gte: new Date(maintenant.getTime() - DOUZE_MOIS), lte: maintenant } },
    orderBy: [{ type: "asc" }, { date: "desc" }],
    select: { type: true, date: true, source: true, lien: true, retenu: true, suite: true, amelioration: { select: { description: true, statut: true } } },
  });
  const TYPES = { REGLEMENTAIRE: "Réglementaire (23)", METIERS: "Métiers et compétences (24)", PEDAGOGIQUE: "Pédagogie et outils (25)" } as const;
  texte(
    "veille.csv",
    csv(
      ["Veille", "Date", "Source", "Lien", "Ce qui en est retenu", "Ce que ça change", "Action d’amélioration"],
      veille.map((e) => [
        TYPES[e.type],
        date(e.date),
        e.source,
        e.lien ?? "",
        e.retenu,
        e.suite ?? "",
        e.amelioration ? `${e.amelioration.description} (${STATUTS_AMELIORATION[e.amelioration.statut]})` : "",
      ]),
    ),
  );

  // ---------- Développement des compétences de l'équipe (indicateur 22) ----------
  // Toute l'équipe (l'indicateur vise l'ensemble du personnel, pas la seule session) : une ligne par action des 8
  // dernières années (durée d'un état des lieux), une ligne vide pour qui n'en a aucune, et ses échéances
  const equipe = await prisma.user.findMany({
    where: { role: { in: ["ADMIN", "FORMATEUR"] }, ...SANS_APERCU },
    orderBy: { name: "asc" },
    select: {
      name: true,
      profilIntervenant: { select: { statut: true, embaucheLe: true } },
      actionsDeveloppement: {
        orderBy: { date: "desc" },
        select: { type: true, date: true, intitule: true, detail: true, lien: true, compteRenduRemis: true },
      },
    },
  });
  const huitAns = new Date(maintenant.getTime() - 8 * 365 * 86_400_000 - 2 * 86_400_000);
  const lignesDeveloppement: Cellule[][] = [];
  for (const m of equipe) {
    const statut = m.profilIntervenant?.statut ?? null;
    const e = etatDeveloppement({ statut, embaucheLe: m.profilIntervenant?.embaucheLe ?? null }, m.actionsDeveloppement, maintenant);
    const personne = [m.name, statut ? LIBELLES_STATUT[statut] : "À préciser", date(m.profilIntervenant?.embaucheLe)];
    const echeances = [date(e.entretien?.le), date(e.etatDesLieux?.le)];
    const actions = m.actionsDeveloppement.filter((a) => a.date >= huitAns);
    if (!actions.length) lignesDeveloppement.push([...personne, "", "", "", "", "", "", ...echeances]);
    for (const a of actions) {
      const entretien = a.type === "ENTRETIEN_PARCOURS" || a.type === "ETAT_DES_LIEUX";
      lignesDeveloppement.push([
        ...personne,
        LIBELLES_TYPE_DEVELOPPEMENT[a.type],
        date(a.date),
        a.intitule,
        a.detail ?? "",
        entretien ? (a.compteRenduRemis ? "oui" : "non") : "",
        a.lien ?? "",
        ...echeances,
      ]);
    }
  }
  texte(
    "developpement-competences.csv",
    csv(
      [
        "Membre de l’équipe",
        "Statut",
        "Date d’embauche",
        "Action",
        "Date",
        "Intitulé",
        "Compte rendu ou ce qui en ressort",
        "Compte rendu remis",
        "Document",
        "Prochain entretien de parcours avant le",
        "Prochain état des lieux avant le",
      ],
      lignesDeveloppement,
    ),
  );

  // ---------- LISEZMOI ----------
  const lisezmoi = [
    `Dossier d'audit Qualiopi : ${session.formation.titre}, session « ${session.nom} »`,
    `${organisme.raisonSociale || "Organisme de formation"}${organisme.nda ? `, déclaration d'activité n° ${organisme.nda}` : ""}${organisme.siret ? `, SIRET ${organisme.siret}` : ""}`,
    `Session du ${jourLong(session.debut)} au ${jourLong(session.fin)}, ${LIBELLES_MODALITE[session.modalite].toLowerCase()}${session.dureeHeures ? `, durée prévue ${session.dureeHeures} h` : ""}.`,
    `Stagiaires inscrits : ${session.inscriptions.length}. Créneaux d'émargement : ${session.creneaux.length}. Réclamations liées à la session : ${reclamations.length}.`,
    `Dossier produit le ${jourLong(maintenant)} à ${heure(maintenant)} (heure de Paris), à partir des données de la plateforme à cet instant.`,
    "",
    "CONTENU ET INDICATEURS QUALIOPI CONCERNÉS",
    "",
    `${emargement.fichier}`,
    "  Feuille d'émargement : une page par créneau, signature de chaque stagiaire (tracé, heure, empreinte SHA-256) et du formateur, absents marqués.",
    "  Indicateurs 11 et 12 (réalisation de la prestation, assiduité et prévention des abandons).",
    "",
    "emargement.csv",
    "  La même feuille en tableau : une ligne par créneau et par stagiaire.",
    "  Indicateur 12.",
    "",
    "stagiaires/<stagiaire>/",
    "  Relevé de réalisation : temps passé par jour sur les leçons, leçons ouvertes et terminées, quiz, créneaux signés, total des heures.",
    "    Indicateurs 11 et 12 ; preuve de réalisation à distance demandée par les financeurs.",
    "  Certificat de réalisation (modèle du ministère du Travail) : heures réalisées, dates d'entrée et de sortie.",
    "    Preuve de réalisation pour les financeurs (CPF, OPCO, France Travail).",
    "  Attestation de fin de formation (article L6353-1 du Code du travail), pour les formations terminées : objectifs, nature, durée, résultats de l'évaluation des acquis.",
    "    Indicateur 11.",
    "  Convention de formation (articles L6353-1 et D6353-1 du Code du travail) ou contrat de formation d'un particulier (articles L6353-3 à L6353-7), quand le tarif et la mention de TVA sont renseignés ; rien pour le CPF (les conditions générales de Mon Compte Formation en tiennent lieu). Signée en ligne, elle porte en dernière page les signatures et leurs preuves.",
    "  Convocation : dates, horaires, lieu ou lien de connexion, programme, contacts des référents.",
    "    Indicateur 9 (information des stagiaires sur les conditions de déroulement).",
    ...contenuStagiaires,
    ...(manques.length
      ? [
          `  Certificats et attestations absents : l'identité de l'organisme est incomplète (${manques.join(", ")}). Complétez-la dans Réglages, onglet Organisme, puis produisez de nouveau le dossier.`,
        ]
      : []),
    "",
    "stagiaires-et-inscriptions.csv",
    "  Inscriptions : statut, financement, entrée et sortie (motif), besoins d'adaptation, acceptation du règlement intérieur et du livret d'accueil, heures retenues.",
    "  Indicateurs 9 (règlement et livret acceptés), 12 (abandons et motifs de sortie), 26 (besoins d'adaptation).",
    "",
    "temps-par-jour.csv",
    "  Temps passé sur les leçons de la formation, par stagiaire et par jour (page de leçon ouverte, visible et active).",
    "  Indicateurs 11 et 12.",
    "",
    "reponses-questionnaires.csv",
    "  Réponses aux questionnaires, une ligne par question : recueil des besoins, évaluation des acquis à l'entrée et à la sortie (score), satisfaction à chaud et à froid (note sur 5).",
    "  Indicateurs 4 et 26 (besoins), 8 (positionnement à l'entrée), 11 (évaluation des acquis à la sortie), 30 (appréciations des stagiaires).",
    "",
    "reclamations.csv",
    "  Réclamations et difficultés signalées pour cette session, réponses apportées et actions d'amélioration qui en découlent.",
    "  Indicateurs 31 (traitement des réclamations) et 32 (amélioration continue).",
    "",
    ...(jury.lisezmoi.length ? [...jury.lisezmoi, ""] : []),
    "intervenants.csv",
    `  Intervenants de la session (${intervenants.length}) : domaines d'intervention, diplômes, expérience, formations suivies, satisfaction de leurs stagiaires et évaluations notées par l'organisme.`,
    "  Indicateur 21 (compétences des intervenants déterminées, mobilisées et évaluées).",
    "",
    "developpement-competences.csv",
    `  Développement des compétences de l'équipe (${equipe.length} ${equipe.length > 1 ? "membres" : "membre"}) : statut, entretiens de parcours professionnel des 8 dernières années et compte rendu remis, formations suivies, échanges de pratiques, prochaines échéances.`,
    "  Indicateur 22 (entretien et développement des compétences des salariés ; pour un dirigeant ou un indépendant, sa formation continue).",
    "",
    "veille.csv",
    `  Journal de veille des 12 derniers mois (${veille.length} entrées) : source, ce qui en est retenu, ce que ça change et l'action d'amélioration qui en est née.`,
    "  Indicateurs 23 (veille réglementaire), 24 (métiers et compétences), 25 (innovations pédagogiques et technologiques).",
    "",
    "FORMAT",
    "",
    "Les fichiers CSV s'ouvrent dans un tableur (UTF-8, séparateur point-virgule). Dates et heures en heure de Paris. Les durées au format h:mm:ss s'additionnent.",
    "Les signatures sont des signatures électroniques simples : chaque tracé est horodaté et scellé par une empreinte SHA-256 du tracé, de la date, de l'adresse IP et du navigateur.",
  ]
    .map((l) => typographie(l))
    .join("\r\n");
  texte("LISEZMOI.txt", `﻿${lisezmoi}\r\n`);

  const zip = zipSync(fichiers, { level: 6, mtime: maintenant });
  return { zip, fichier: `${racine}.zip` };
}
