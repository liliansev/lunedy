// Données de la démo, posées sur celles des seeds de prisma/ : une session en cours complète, des conventions à chaque
// étape de leur signature, l'émargement du jour, deux jurys, des livrables, des lives, des automatisations. Tout est
// fictif et part d'aujourd'hui : la démo se remet à neuf chaque nuit (scripts/demo/demarrer.mjs, qui lance ce script).
import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import type { Prisma } from "@/generated/prisma/client";
import { ouvrirAcces } from "@/lib/acces";
import { prisma } from "@/lib/db";
import { creerBrouillon, facturationSession, relier } from "@/lib/facturation";
import { dateParis, partiesParis } from "@/lib/heure-paris";
import { empreinteFormateur, empreinteSignature } from "@/lib/qualiopi/emargement";
import { contresigner, demanderSignature, pdfParLien, signerParLeClient } from "@/lib/qualiopi/signature-convention";
import { deposerObjet } from "@/lib/r2";
import type { DonneesAtelier } from "@/lib/validations/atelier";

const { DATABASE_URL = "", DEMO_URL = "", DEMO_ROLES = "" } = process.env;
if (new URL(DATABASE_URL).pathname !== "/lunedy_demo") throw new Error("Données de la démo : base lunedy_demo seulement.");

const JOUR_MS = 86_400_000;
const MINUTE = 60_000;
const maintenant = Date.now();
// Jour de Paris décalé de n jours, à l'heure dite
const aParis = (n: number, heure: string) => dateParis(partiesParis(new Date(maintenant + n * JOUR_MS)).jour, heure);
const minutes = (d: Date, m: number) => new Date(d.getTime() + m * MINUTE);
const visio = (salle: string) => `${DEMO_URL}/demo/visio?salle=${encodeURIComponent(salle)}`;
const reussi = <T extends { ok: boolean }>(issue: T, quoi: string) => {
  if (!issue.ok) throw new Error(`${quoi} : ${JSON.stringify(issue)}`);
  return issue as Extract<T, { ok: true }>;
};

const ORIGINE = { ip: "192.0.2.20", userAgent: "Mozilla/5.0 (démonstration)" };
// Tracé de signature fictif, varié par personne
function trace(n: number) {
  const a = 40 + (n % 5) * 12;
  const b = 90 + (n % 3) * 15;
  return `M ${a} ${b} C ${a + 40} 40 ${a + 90} 160 ${a + 140} ${b} S ${a + 230} 50 ${a + 300} ${b + 10} M ${a + 60} ${b + 30} L ${a + 260} ${b + 22}`;
}

const ATELIER: DonneesAtelier = {
  objectif: "Écrire la fiche d’accueil d’un nouveau collègue de votre équipe.",
  duree: "45 minutes",
  livrable: "Une fiche d’une page",
  etapes: [
    "Choisissez un poste que vous connaissez bien.",
    "Listez ce que la personne doit savoir faire à la fin de sa première semaine.",
    "Rangez ces points par jour, trois au plus par jour.",
    "Notez pour chacun qui l’accompagne et comment vous vérifiez que c’est acquis.",
  ],
  verifications: ["La fiche tient sur une page.", "Chaque jour a un objectif vérifiable.", "Le nom d’un référent figure sur la fiche."],
  correctionMd:
    "Une bonne fiche se lit en deux minutes. **Lundi** : accès, présentation de l’équipe, premier geste simple. **Mercredi** : premier travail relu ensemble. **Vendredi** : bilan de vingt minutes, avec une chose à garder et une à améliorer.",
};

// Adresses des seeds, en .invalid, remplacées : l'application refuse d'écrire à .invalid, et la démo montre ses e-mails
async function remplacerLesAdresses() {
  const paires = [
    ["@qualiopi-demo.invalid", "@stagiaires.example"],
    ["@demo.invalid", "@demo.example"],
    ["exemple.invalid", "formations.example"],
  ];
  for (const [avant, apres] of paires) {
    await prisma.$executeRaw`UPDATE "user" SET email = replace(email, ${avant}, ${apres})`;
    await prisma.$executeRaw`UPDATE "Reclamation" SET email = replace(email, ${avant}, ${apres})`;
    await prisma.$executeRaw`UPDATE "Reglages" SET organisme = replace(organisme::text, ${avant}, ${apres})::jsonb`;
  }
}

async function main() {
  await remplacerLesAdresses();
  const admin = await prisma.user.findFirstOrThrow({ where: { role: "ADMIN" }, select: { id: true, name: true, email: true } });
  await prisma.reglages.update({
    where: { id: "unique" },
    data: {
      contact: "contact@formations.example",
      fonctions: { lives: true, qualiopi: true, chat: false, bacASable: false },
      // Les séances d'aujourd'hui se signent toute la journée
      emargement: { avance: 120, marge: 720 },
    },
  });

  // ---------- Formation : une vidéo, un atelier ----------

  const formation = await prisma.formation.findUniqueOrThrow({
    where: { slug: "demonstration" },
    select: {
      id: true,
      tags: { select: { id: true, cle: true } },
      modules: { orderBy: { position: "asc" }, select: { id: true, lecons: { orderBy: { position: "asc" } } } },
    },
  });
  const groupe = formation.tags[0];
  const lecons = formation.modules.flatMap((m) => m.lecons);
  const lecon = (slug: string) => lecons.find((l) => l.slug === slug)!;
  await prisma.lecon.update({
    where: { id: lecon("video-de-test").id },
    data: { titre: "Réussir le premier jour", videoCle: "demo/video", dureeSecondes: 120 },
  });
  const atelier = await prisma.lecon.create({
    data: {
      moduleId: formation.modules[1].id,
      slug: "fiche-accueil",
      titre: "Atelier : votre fiche d’accueil",
      type: "ATELIER",
      statut: "PUBLIEE",
      publieeLe: aParis(-120, "10:00"),
      position: 3,
      contenuMd: "Passez à la pratique : cette fiche servira dès votre prochaine arrivée.",
      donnees: ATELIER,
    },
  });
  await prisma.tag.update({
    where: { id: groupe.id },
    data: { nom: "Accueillir un nouveau collègue", lives: true, suiviPresence: true },
  });
  await prisma.formation.update({ where: { id: formation.id }, data: { tags: { connect: [{ cle: "demo-presentiel" }, { cle: "demo-distance" }] } } });

  // ---------- Tags et automatisations ----------

  const [nouveau, relance] = await Promise.all([
    prisma.etiquette.create({ data: { nom: "Nouveau stagiaire", couleur: "BLEU" } }),
    prisma.etiquette.create({ data: { nom: "À relancer", couleur: "ORANGE" } }),
  ]);
  const accueil = await prisma.automatisation.create({
    data: {
      nom: "Accueil des nouveaux stagiaires",
      declencheur: "ACCES_DONNE",
      groupeSourceId: groupe.id,
      active: true,
      actifDepuis: minutes(new Date(maintenant), -5),
      etapes: {
        create: [
          { type: "ACTION", ordre: 0, action: "AJOUTER_TAGS", etiquettes: { connect: { id: nouveau.id } } },
          {
            type: "ACTION",
            ordre: 1,
            action: "ENVOYER_EMAIL",
            config: {
              emailObjet: "Bienvenue dans votre formation",
              emailMessage: "Bonjour {{prenom}},\n\nVotre formation est ouverte. Commencez par la première leçon : elle dure deux minutes.",
            },
          },
          { type: "ATTENTE", ordre: 2, config: { quantite: 7, unite: "JOURS" } },
        ],
      },
    },
    select: { id: true },
  });
  const condition = await prisma.etapeAutomatisation.create({
    data: { automatisationId: accueil.id, type: "CONDITION", ordre: 3, condition: "PROGRESSION_MIN", formationId: formation.id, config: { seuil: 25 } },
    select: { id: true },
  });
  await prisma.etapeAutomatisation.create({
    data: {
      automatisationId: accueil.id,
      type: "ACTION",
      parentId: condition.id,
      branche: "OUI",
      ordre: 0,
      action: "NOTE_FICHE",
      config: { note: "{{prenom}} a bien démarré : plus d’un quart de la formation en une semaine." },
    },
  });
  for (const [ordre, etape] of [
    { action: "AJOUTER_TAGS" as const, etiquettes: { connect: { id: relance.id } } },
    { action: "ALERTER" as const, config: { alerteMessage: "Ce stagiaire avance peu : un appel l’aiderait." } },
  ].entries())
    await prisma.etapeAutomatisation.create({
      data: { automatisationId: accueil.id, type: "ACTION", parentId: condition.id, branche: "NON", ordre, ...etape },
    });
  await prisma.automatisation.create({
    data: {
      nom: "Retour sur un livrable",
      declencheur: "LIVRABLE_CORRIGE",
      leconSourceId: atelier.id,
      active: true,
      etapes: { create: { type: "ACTION", ordre: 0, action: "NOTE_FICHE", config: { note: "Livrable corrigé : fiche d’accueil." } } },
    },
  });
  await prisma.automatisation.create({
    data: {
      nom: "Relance des stagiaires inactifs",
      declencheur: "INACTIF",
      delaiJours: 14,
      active: false,
      etapes: {
        create: {
          type: "ACTION",
          ordre: 0,
          action: "ENVOYER_EMAIL",
          config: { emailObjet: "On reprend ?", emailMessage: "Bonjour {{prenom}},\n\nVotre formation vous attend, là où vous l’avez laissée." },
        },
      },
    },
  });

  // ---------- Session en cours : trois formateurs, huit stagiaires ----------

  const session = await prisma.sessionFormation.findFirstOrThrow({ where: { nom: "Session en classe virtuelle" }, select: { id: true } });
  await prisma.sessionFormation.updateMany({ where: { lienVisio: { not: null } }, data: { lienVisio: visio("Salle principale") } });
  await prisma.sessionFormation.update({
    where: { id: session.id },
    data: {
      nom: "Session d’hiver",
      debut: aParis(-14, "09:00"),
      fin: aParis(12, "18:00"),
      lieu: "À distance, en classe virtuelle",
      horaires: "Classes virtuelles de 9 h à 12 h 30 ou de 14 h à 17 h 30 ; leçons en ligne à votre rythme",
    },
  });
  const lucie = await prisma.user.findUniqueOrThrow({ where: { email: "lucie.morel@stagiaires.example" }, select: { id: true, name: true } });
  await prisma.user.update({ where: { id: lucie.id }, data: { email: "lucie.morel@formations.example" } });
  const formateur = async (name: string, email: string, domaines: string) => {
    const user = await prisma.user.create({
      data: { id: randomUUID(), name, email, emailVerified: true, role: "FORMATEUR" },
      select: { id: true, name: true },
    });
    await prisma.profilIntervenant.create({ data: { userId: user.id, domaines, statut: "EXTERIEUR" } });
    await prisma.formateurSession.create({ data: { sessionId: session.id, userId: user.id, droit: "INTERVENANT" } });
    return user;
  };
  const samuel = await formateur("Samuel Okafor", "samuel.okafor@formations.example", "Tutorat, transmission des gestes métier");
  const nadia = await formateur("Nadia Benhamou", "nadia.benhamou@formations.example", "Accessibilité, évaluation des acquis");

  // Les nouveaux inscrits arrivent par l'application : l'automatisation d'accueil part, son e-mail aussi
  type Ajout = Parameters<typeof prisma.inscription.create>[0]["data"];
  const inscrire = async (nom: string, donnees: Partial<Ajout>) => {
    const email = `${nom.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, ".")}@stagiaires.example`;
    const { userId } = await ouvrirAcces({ email, nom, tag: groupe.cle, origine: "MANUEL", reference: `demo:${email}`, envoyerEmail: true });
    await prisma.user.update({ where: { id: userId }, data: { emailVerified: true, createdAt: aParis(-20, "10:00") } });
    return prisma.inscription.create({
      data: {
        sessionId: session.id,
        userId,
        statut: "EN_COURS",
        tarifCentimes: 120_000,
        entreeLe: aParis(-14, "09:00"),
        convocationEnvoyeeLe: aParis(-21, "10:00"),
        reglementAccepteLe: aParis(-15, "18:00"),
        ...donnees,
      } as Ajout,
      select: { id: true, userId: true, user: { select: { name: true, email: true } } },
    });
  };
  const societe = (entreprise: string, entrepriseSiret: string, entrepriseAdresse: string, entrepriseContact: string) => ({
    entreprise,
    entrepriseSiret,
    entrepriseAdresse,
    entrepriseContact,
    typeStagiaire: "SALARIE" as const,
  });

  const eleve = await prisma.user.update({
    where: { email: "eleve@demo.example" },
    data: {
      name: "Léa Marchand",
      email: "lea.marchand@stagiaires.example",
      emailVerified: true,
      adressePostale: "8 rue des Tilleuls, 44000 Nantes",
      createdAt: aParis(-20, "10:00"),
    },
    select: { id: true },
  });
  const lea = await prisma.inscription.update({
    where: { sessionId_userId: { sessionId: session.id, userId: eleve.id } },
    data: {
      statut: "EN_COURS",
      financement: "PERSONNEL",
      numeroDossier: null,
      entreeLe: aParis(-14, "09:00"),
      convocationEnvoyeeLe: aParis(-21, "10:00"),
      reglementAccepteLe: aParis(-15, "18:00"),
    },
    select: { id: true, userId: true, user: { select: { name: true, email: true } } },
  });
  const atelierRousseau = societe("Atelier Rousseau", "90000000000078", "3 rue des Lilas, 31000 Toulouse", "Denis Rousseau, gérant");
  const amelie = await inscrire("Amélie Rousseau", { financement: "OPCO", numeroDossier: "OPCO-51204", ...atelierRousseau });
  const morvan = societe("Morvan Logistique", "90000000000086", "15 quai des Docks, 76600 Le Havre", "Hélène Morvan, directrice");
  const bastien = await inscrire("Bastien Morvan", { financement: "ENTREPRISE", ...morvan });
  const perrin = societe("Perrin et Associés", "90000000000094", "27 cours Mirabeau, 13100 Aix-en-Provence", "Luc Perrin, associé");
  const chloe = await inscrire("Chloé Perrin", { financement: "OPCO", numeroDossier: "OPCO-51219", ...perrin });
  const amrani = societe("Amrani Services", "90000000000102", "9 rue de Metz, 54000 Nancy", "Salma Amrani, responsable RH");
  const driss = await inscrire("Driss Amrani", { financement: "ENTREPRISE", ...amrani });
  const emilie = await inscrire("Émilie Vasseur", { financement: "CPF", numeroDossier: "CPF-2026-3107", typeStagiaire: "PARTICULIER" });
  const fabien = await inscrire("Fabien Lopez", {
    financement: "CPF",
    numeroDossier: "CPF-2026-3112",
    typeStagiaire: "PARTICULIER",
    statut: "ABANDON",
    sortieLe: aParis(-5, "18:00"),
    motifSortie: "Reprise d’un emploi à temps plein.",
  });
  const gaelle = await inscrire("Gaëlle Tanguy", {
    financement: "ENTREPRISE",
    ...societe("Tanguy Paysages", "90000000000110", "2 route de la Mer, 29200 Brest", "Yann Tanguy, gérant"),
    entreeLe: aParis(-3, "09:00"),
  });

  // ---------- Conventions : une à chaque étape de la signature ----------

  const envoyer = async (inscriptionId: string, signataire: { nom: string; qualite: string | null; email: string }) => {
    reussi(await demanderSignature({ inscriptionId, ...signataire }, admin), `Convention de ${signataire.nom}`);
    const { id } = await prisma.signatureConvention.findFirstOrThrow({ where: { inscriptionId, active: true }, select: { id: true } });
    const signer = async (n: number) => {
      await pdfParLien(id);
      reussi(await signerParLeClient({ id, nom: signataire.nom, qualite: signataire.qualite, trace: trace(n), ...ORIGINE }), `Signature de ${signataire.nom}`);
    };
    const contresignee = async () =>
      reussi(await contresigner({ id, nom: admin.name, qualite: "Présidente", trace: trace(4), ...ORIGINE }, admin), `Contreseing pour ${signataire.nom}`);
    return { signer, contresignee };
  };
  await envoyer(lea.id, { nom: lea.user.name, qualite: null, email: lea.user.email });
  await envoyer(bastien.id, { nom: "Hélène Morvan", qualite: "Directrice", email: "h.morvan@entreprises.example" });
  await (await envoyer(chloe.id, { nom: "Luc Perrin", qualite: "Associé", email: "l.perrin@entreprises.example" })).signer(1);
  const deDriss = await envoyer(driss.id, { nom: "Salma Amrani", qualite: "Responsable RH", email: "s.amrani@entreprises.example" });
  await deDriss.signer(2);
  await deDriss.contresignee();

  // ---------- Émargement ----------

  await prisma.creneauEmargement.deleteMany({ where: { sessionId: session.id } });
  type Personne = { id: string; name: string };
  const seance = (
    jour: number,
    debut: string,
    fin: string,
    intitule: string,
    formateurs: Personne[],
    salles: { formateur: Personne; inscrits: { id: string }[] }[] = [],
  ) =>
    prisma.creneauEmargement.create({
      data: {
        sessionId: session.id,
        debut: aParis(jour, debut),
        fin: aParis(jour, fin),
        intitule,
        formateurs: { create: formateurs.map((f) => ({ userId: f.id })) },
        salles: {
          create: (salles.length ? salles : [{ formateur: formateurs[0], inscrits: [] }]).map((s, position) => ({
            libelle: `Salle de ${s.formateur.name.split(" ")[0]}`,
            url: visio(`Salle de ${s.formateur.name.split(" ")[0]}`),
            position,
            formateurId: s.formateur.id,
            inscriptions: { connect: s.inscrits.map((i) => ({ id: i.id })) },
          })),
        },
      },
    });
  const signer = async (creneau: { id: string; debut: Date; fin: Date }, inscrits: { id: string }[], formateurs: Personne[]) => {
    for (const [n, inscrit] of inscrits.entries()) {
      const donnees = {
        creneauId: creneau.id,
        inscriptionId: inscrit.id,
        trace: trace(n),
        signeLe: minutes(creneau.debut, 3 + n * 2),
        ip: `192.0.2.${30 + n}`,
        userAgent: ORIGINE.userAgent,
      };
      await prisma.signatureEmargement.create({ data: { ...donnees, empreinte: empreinteSignature(donnees) } });
    }
    for (const [n, f] of formateurs.entries()) {
      const donnees = {
        creneauId: creneau.id,
        userId: f.id,
        nomSigne: f.name,
        trace: trace(7 + n),
        signeLe: minutes(creneau.fin, 4 + n),
        saisieParId: null,
        ...ORIGINE,
      };
      await prisma.signatureFormateurCreneau.create({ data: { ...donnees, empreinte: empreinteFormateur(donnees) } });
    }
  };
  const absent = (creneau: { id: string; fin: Date }, inscrit: { id: string }, motif: string | null) =>
    prisma.absenceCreneau.create({
      data: { creneauId: creneau.id, inscriptionId: inscrit.id, justifiee: motif !== null, motif, noteParId: lucie.id, noteLe: creneau.fin },
    });

  const ouverture = await seance(-14, "09:00", "12:30", "Ouverture et tour de table", [lucie]);
  await signer(ouverture, [lea, amelie, chloe, driss, emilie, fabien], [lucie]);
  await absent(ouverture, bastien, "Arrêt de travail transmis");
  const gestes = await seance(
    -7,
    "14:00",
    "17:30",
    "Transmettre un geste métier",
    [lucie, samuel],
    [
      { formateur: lucie, inscrits: [lea, amelie, bastien, chloe] },
      { formateur: samuel, inscrits: [driss, emilie, fabien] },
    ],
  );
  await signer(gestes, [lea, amelie, bastien, chloe, driss, fabien], [lucie, samuel]);
  await absent(gestes, emilie, null);
  await seance(
    0,
    "09:00",
    "12:30",
    "Mises en situation, en deux groupes",
    [lucie, samuel],
    [
      { formateur: lucie, inscrits: [lea, amelie, bastien, chloe] },
      { formateur: samuel, inscrits: [driss, emilie, gaelle] },
    ],
  );
  await seance(0, "14:00", "17:30", "Vérifier que la consigne est comprise", [nadia]);
  await seance(5, "09:00", "12:30", "Le bilan de la première semaine", [samuel]);
  await seance(12, "14:00", "17:30", "Synthèse et suites", [lucie, nadia]);

  // ---------- Jurys ----------

  const jure = await prisma.user.update({
    where: { email: "marc.leroy@stagiaires.example" },
    data: { email: "marc.leroy@jury.example" },
    select: { id: true },
  });
  await prisma.epreuveCertification.updateMany({ where: { lienVisio: { not: null } }, data: { lienVisio: visio("Salle du jury") } });
  // Notation en cours : à une heure de bureau, quelle que soit l'heure de la remise à neuf
  await prisma.passageEpreuve.updateMany({
    where: { epreuveId: "demo-jury-epreuve-octobre", figeLe: null, debut: { gte: aParis(0, "00:00"), lt: aParis(1, "00:00") } },
    data: { debut: aParis(0, "10:00"), fin: aParis(0, "10:30") },
  });
  for (const [k, inscrit] of [amelie, chloe, driss].entries()) {
    const debut = aParis(1, `${11 + k}:00`);
    await prisma.passageEpreuve.create({
      data: {
        epreuveId: "demo-jury-epreuve-novembre",
        inscriptionId: inscrit.id,
        debut,
        fin: minutes(debut, 30),
        statut: "PLANIFIE",
        invitationEnvoyeeLe: aParis(-6, "10:00"),
        jures: { create: [jure, lucie].map((j) => ({ userId: j.id })) },
      },
    });
  }

  // ---------- Progression, livrables, questions, notes ----------

  // Date de Paris telle que la base la garde (minuit UTC)
  const jourDe = (d: Date) => new Date(`${partiesParis(d).jour}T00:00:00Z`);
  const venir = (userId: string, jours: number[]) =>
    prisma.visiteJour.createMany({ data: jours.map((n) => ({ userId, jour: jourDe(aParis(n, "12:00")) })), skipDuplicates: true });
  const terminer = async (userId: string, slugs: string[], jour: number) => {
    const faites = slugs.map((slug, n) => ({ leconId: lecon(slug).id, termineeLe: minutes(aParis(jour + n, "18:00"), n * 7) }));
    await prisma.progression.createMany({ data: faites.map((f) => ({ userId, statut: "TERMINEE" as const, ...f })), skipDuplicates: true });
    await prisma.tempsLecon.createMany({
      data: faites.map((f, n) => ({ userId, leconId: f.leconId, jour: jourDe(f.termineeLe), secondes: 540 + n * 260, updatedAt: f.termineeLe })),
      skipDuplicates: true,
    });
    await venir(
      userId,
      slugs.map((_, n) => jour + n),
    );
  };
  await terminer(lea.userId, ["video-de-test", "preparer-arrivee", "quiz-arrivee"], -12);
  await terminer(amelie.userId, ["video-de-test", "preparer-arrivee"], -6);
  await terminer(bastien.userId, ["video-de-test"], -3);
  await terminer(chloe.userId, ["video-de-test", "preparer-arrivee", "quiz-arrivee", "pour-aller-plus-loin", "premiere-semaine"], -7);
  // Driss ne vient plus : il figure dans « Suivi »
  await terminer(driss.userId, ["video-de-test"], -13);
  await venir(lea.userId, [-4, -1]);
  await venir(chloe.userId, [-1, 0]);
  await venir(emilie.userId, [-2]);
  await venir(gaelle.userId, [-1]);

  const anciens = await prisma.inscription.findMany({
    where: { session: { nom: "Session d’octobre 2026" }, statut: "TERMINEE" },
    orderBy: { createdAt: "asc" },
    select: {
      userId: true,
      user: { select: { name: true } },
      reponses: { where: { moment: { in: ["UNIQUE", "ENTREE"] } }, include: { questionnaire: { select: { type: true } } } },
    },
  });
  await prisma.progression.createMany({
    data: anciens.map((a) => ({ userId: a.userId, leconId: atelier.id, statut: "TERMINEE" as const, termineeLe: aParis(-50, "18:00") })),
  });
  // Questionnaires d'entrée : les réponses de la session d'octobre, reprises pour cinq stagiaires
  for (const [n, inscrit] of [amelie, bastien, chloe, driss, emilie].entries())
    for (const r of anciens[n % anciens.length].reponses.filter((r) => ["BESOINS", "EVALUATION"].includes(r.questionnaire.type)))
      await prisma.reponseQuestionnaire.create({
        data: {
          questionnaireId: r.questionnaireId,
          inscriptionId: inscrit.id,
          moment: r.moment,
          reponses: r.reponses as Prisma.InputJsonValue,
          score: r.score,
          createdAt: aParis(r.moment === "ENTREE" ? -14 : -16, "09:15"),
        },
      });
  const deposer = async (userId: string, nom: string, jour: number, correction?: string) => {
    const quand = aParis(jour, "17:40");
    const fichier = `ateliers/${atelier.id}/${userId}/${quand.getTime()}-fiche-accueil.txt`;
    const texte = `Fiche d'accueil, ${nom}\n\nLundi : présentation de l'équipe, accès aux outils.\nMercredi : premier dossier relu ensemble.\nVendredi : bilan de vingt minutes.\n`;
    await deposerObjet(fichier, new TextEncoder().encode(texte).buffer as ArrayBuffer, "text/plain; charset=utf-8");
    await prisma.depotAtelier.create({
      data: {
        userId,
        leconId: atelier.id,
        fichier,
        message: "Voici ma fiche. J’ai un doute sur le mercredi : est-ce trop tôt ?",
        createdAt: quand,
        ...(correction ? { statut: "CORRIGE" as const, correction, corrigeLe: aParis(jour + 2, "11:00") } : {}),
      },
    });
  };
  await deposer(chloe.userId, chloe.user.name, -1);
  await deposer(anciens[0].userId, anciens[0].user.name, -2);
  await deposer(
    anciens[1].userId,
    anciens[1].user.name,
    -55,
    "Fiche claire, qui tient sur une page. Ajoutez le nom du référent de chaque jour, et elle est prête à servir.",
  );
  await prisma.progression.create({ data: { userId: chloe.userId, leconId: atelier.id, statut: "TERMINEE", termineeLe: aParis(-1, "17:40") } });

  await prisma.commentaire.create({
    data: {
      leconId: lecon("preparer-arrivee").id,
      userId: bastien.userId,
      texte: "Chez nous, les accès arrivent souvent deux jours après la personne. Vous conseillez quoi en attendant ?",
      createdAt: aParis(-1, "08:50"),
    },
  });
  const question = await prisma.commentaire.create({
    data: {
      leconId: lecon("video-de-test").id,
      userId: amelie.userId,
      texte: "Faut-il prévoir un référent différent chaque jour, ou toujours le même ?",
      secondes: 62,
      createdAt: aParis(-4, "14:10"),
    },
  });
  await prisma.commentaire.create({
    data: {
      leconId: question.leconId,
      parentId: question.id,
      userId: admin.id,
      equipe: true,
      texte: "Le même la première semaine : la personne sait à qui s’adresser. Vous pouvez varier ensuite.",
      createdAt: aParis(-4, "16:30"),
    },
  });
  await prisma.noteFiche.create({
    data: {
      userId: lea.userId,
      auteurId: admin.id,
      texte: "Préfère être appelée après 17 h. Finance elle-même sa formation.",
      createdAt: aParis(-13, "11:20"),
    },
  });

  // ---------- Lives, offre, facturation ----------

  const live = (titre: string, description: string, jour: number, debut: string, fin: string) =>
    prisma.evenement.create({
      data: { titre, description, debut: aParis(jour, debut), fin: aParis(jour, fin), lienMeet: visio(titre), tags: { connect: { id: groupe.id } } },
    });
  const passe = await live("Vos questions sur l’accueil", "Une heure pour revenir sur vos cas concrets.", -9, "18:00", "19:00");
  await prisma.presenceLive.createMany({
    data: [lea, amelie, chloe, driss].map((i, n) => ({ evenementId: passe.id, userId: i.userId, source: n < 3 ? ("REJOINDRE" as const) : ("ADMIN" as const) })),
  });
  await live("Atelier en direct : la première semaine", "On construit ensemble une fiche d’accueil, de la page blanche au bilan.", 2, "18:00", "19:00");
  await live("Clinique des cas difficiles", "Apportez une situation qui vous a posé problème.", 9, "12:30", "13:30");

  await prisma.offre.create({
    data: {
      nom: "Accueillir et former un nouveau collègue",
      slug: "accueillir-et-former",
      accroche: "Réussissez chaque arrivée dans votre équipe.",
      presentation: "Une formation à distance de **14 heures**, avec deux classes virtuelles et un livrable corrigé.",
      placesMax: 12,
      tags: { connect: { id: groupe.id } },
    },
  });

  // Outil de facturation fictif : la clé est celle de scripts/qa/fausse-facturation.ts
  reussi(await relier("QONTO", "essai:secret"), "Facturation");
  const { payeurs } = await facturationSession(session.id);
  const payeur = payeurs.find((p) => p.nom === "Amrani Services");
  if (!payeur) throw new Error("Facturation : Amrani Services manque parmi les payeurs.");
  reussi(await creerBrouillon(session.id, payeur.cle, payeur.totalCentimes), "Brouillon de facture");

  await writeFile(DEMO_ROLES, JSON.stringify({ admin: admin.id, formateur: lucie.id, jury: jure.id, stagiaire: lea.userId }));
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  // Les lectures de l'application gardent des connexions ouvertes : la sortie est explicite
  .finally(() => prisma.$disconnect().finally(() => process.exit()));
