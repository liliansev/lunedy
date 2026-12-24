import "server-only";
import { prisma } from "@/lib/db";
import { type Cellule, csv } from "@/lib/qualiopi/documents/csv";
import { lireReglagesQualiopi } from "@/lib/qualiopi/organisme";
import { type FINANCEMENTS, lireFiche, type Organisme, TAUX_TVA_NORMAL, type TYPES_STAGIAIRE, typeStagiaireDeduit } from "@/lib/validations/qualiopi";

// Bilan pédagogique et financier (Cerfa n° 10443*17, notice n° 50199#17) : ce que la plateforme sait calculer pour un
// exercice (année civile, de janvier à décembre, heure de Paris), à recopier dans Mon Activité Formation.
// - Inscriptions retenues : celles dont la période de réalisation (entrée et sortie du stagiaire, sinon début et fin de
//   la session) touche l'exercice.
// - Heures : heures réalisées dans l'exercice, comme lib/qualiopi/heures.ts (temps passé sur les leçons de la formation
//   pendant la période du stagiaire, plus la durée des créneaux signés), arrondies au quart d'heure par stagiaire. Des
//   heures saisies par l'équipe ne se découpent pas par jour : elles comptent en entier dans l'exercice où la période
//   finit. Un stagiaire sans aucune heure dans l'exercice n'entre pas au cadre F (il n'a rien suivi), mais son tarif
//   compte au cadre C si sa période y finit.
// - Produits (cadre C) : tarif TTC de l'inscription, rattaché à l'exercice où la période finit, ramené hors taxes selon
//   la mention de TVA de l'organisme, arrondi à l'euro. Ce n'est pas la comptabilité : à rapprocher des factures.
// - Ce que la plateforme ne connaît pas : charges (cadre D), formateurs et leurs heures (cadre E), sous-traitance (F-2
//   et G, ligne 10 du cadre C), autres produits, part du chiffre d'affaires, codes de spécialité (F-4), niveaux des
//   certifications (F-3).

type Financement = (typeof FINANCEMENTS)[number];
type TypeStagiaire = (typeof TYPES_STAGIAIRE)[number];

export type LigneProduits = { cle: string; ligne: string; libelle: string; centimes: number; inscriptions: number; note?: string };
export type LigneStagiaires = { cle: string; ligne: string; libelle: string; stagiaires: number; heures: number; note?: string };
export type InscriptionIncomplete = { id: string; sessionId: string; nom: string; session: string; formation: string; manques: string[] };

export type Bpf = {
  exercice: number;
  du: Date;
  au: Date;
  mentionTva: Organisme["mentionTva"];
  // Montants hors taxes calculables (mention de TVA renseignée) ; sinon le cadre C est en TTC
  horsTaxes: boolean;
  produits: { lignes: LigneProduits[]; totalOrganismes: number; total: number; nonClasses: number; sansTarif: number };
  // Total (1) : tous les stagiaires suivis, à classer compris, pour qu'il égale les totaux de F-3 et F-4
  stagiaires: { lignes: LigneStagiaires[]; total: { stagiaires: number; heures: number }; aPreciser: { stagiaires: number; heures: number } };
  distance: { stagiaires: number; heures: number };
  objectifs: { lignes: LigneStagiaires[]; total: { stagiaires: number; heures: number } };
  specialites: { formation: string; certification: string | null; stagiaires: number; heures: number }[];
  incompletes: InscriptionIncomplete[];
  retenues: number;
  sansHeure: number;
};

const JOUR = 86_400_000;
const quart = (secondes: number) => Math.round(secondes / 900) / 4;

// Bornes de l'année civile en heure de Paris : instants et jours (@db.Date, minuit UTC)
function bornes(annee: number) {
  const du = new Date(`${annee}-01-01T00:00:00+01:00`);
  const au = new Date(`${annee + 1}-01-01T00:00:00+01:00`);
  return { du, au, jourDebut: new Date(`${annee}-01-01T00:00:00Z`), jourFin: new Date(`${annee}-12-31T00:00:00Z`) };
}
const jourParis = (d: Date) => new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(d)}T00:00:00Z`);

// Ligne du cadre C selon le financement (et apprenti pour l'OPCO) ; null : non classé
function ligneProduit(financement: Financement, type: TypeStagiaire | null): string | null {
  switch (financement) {
    case "ENTREPRISE":
      return "1";
    case "OPCO":
      return type === "APPRENTI" ? "2a" : "2h";
    case "CPF":
      return "2e";
    case "FRANCE_TRAVAIL":
      return "7";
    case "PERSONNEL":
      return "9";
    case "AUTRE":
      return null;
  }
}

const LIGNES_C: Omit<LigneProduits, "centimes" | "inscriptions">[] = [
  { cle: "1", ligne: "1", libelle: "Entreprises, pour la formation de leurs salariés" },
  { cle: "2a", ligne: "2 a", libelle: "Organismes gestionnaires des fonds : contrats d’apprentissage" },
  { cle: "2e", ligne: "2 e", libelle: "Organismes gestionnaires des fonds : compte personnel de formation" },
  {
    cle: "2h",
    ligne: "2 h",
    libelle: "Organismes gestionnaires des fonds : plan de développement des compétences ou autres dispositifs",
    note: "OPCO rangé ici par défaut : contrat de professionnalisation (b), Pro-A (c) ou transition professionnelle (d) sont à reclasser à la main",
  },
  { cle: "7", ligne: "7", libelle: "France Travail" },
  { cle: "9", ligne: "9", libelle: "Particuliers à titre individuel et à leurs frais" },
];

const LIGNES_F1: { type: TypeStagiaire; ligne: string }[] = [
  { type: "SALARIE", ligne: "a" },
  { type: "APPRENTI", ligne: "b" },
  { type: "DEMANDEUR_EMPLOI", ligne: "c" },
  { type: "PARTICULIER", ligne: "d" },
  { type: "AUTRE", ligne: "e" },
];
const LIBELLES_F1: Record<TypeStagiaire, string> = {
  SALARIE: "Salariés d’employeurs privés hors apprentis",
  APPRENTI: "Apprentis",
  DEMANDEUR_EMPLOI: "Personnes en recherche d’emploi",
  PARTICULIER: "Particuliers à leurs propres frais",
  AUTRE: "Autres stagiaires",
};

// Objectif général (F-3) lu dans le texte libre « certification » de la fiche : RNCP (a), répertoire spécifique (b),
// sinon autre formation professionnelle (d). Les CQP hors répertoire (c), bilans de compétences (e) et VAE (f) ne se
// déduisent pas.
function objectifDe(certification: string | null | undefined): "a" | "b" | "d" {
  if (!certification) return "d";
  if (/rncp/i.test(certification)) return "a";
  if (/\bRS\s?\d|\bRS\b|r[ée]pertoire sp[ée]cifique/i.test(certification)) return "b";
  return "d";
}
const LIGNES_F3 = [
  { cle: "a", libelle: "Diplôme, titre ou CQP enregistré au RNCP", note: "Niveaux (2 à 8) non connus de la plateforme : à répartir" },
  { cle: "b", libelle: "Certification ou habilitation du répertoire spécifique (RS)" },
  { cle: "c", libelle: "CQP non enregistré au RNCP ni au RS" },
  { cle: "d", libelle: "Autres formations professionnelles" },
  { cle: "e", libelle: "Bilans de compétences" },
  { cle: "f", libelle: "Accompagnement à la validation des acquis de l’expérience" },
] as const;

export function exerciceParDefaut(maintenant = new Date()) {
  return Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric" }).format(maintenant)) - 1;
}

export function horsTaxes(centimesTtc: number, mention: Organisme["mentionTva"]) {
  return mention === "assujetti" ? Math.round(centimesTtc / (1 + TAUX_TVA_NORMAL)) : centimesTtc;
}

export async function bilanPedagogiqueFinancier(annee: number): Promise<Bpf> {
  const { du, au, jourDebut, jourFin } = bornes(annee);
  const [reglages, inscriptions] = await Promise.all([
    lireReglagesQualiopi(),
    // Candidates larges (session qui touche l'exercice), filtrées ensuite sur la période du stagiaire
    prisma.inscription.findMany({
      where: { session: { debut: { lt: au }, fin: { gte: du } } },
      orderBy: [{ session: { debut: "asc" } }, { user: { name: "asc" } }],
      select: {
        id: true,
        userId: true,
        financement: true,
        typeStagiaire: true,
        tarifCentimes: true,
        entreeLe: true,
        sortieLe: true,
        heuresRealisees: true,
        user: { select: { name: true } },
        signatures: { select: { creneau: { select: { debut: true, fin: true } } } },
        session: {
          select: {
            id: true,
            nom: true,
            debut: true,
            fin: true,
            modalite: true,
            formation: { select: { id: true, titre: true, fiche: true } },
          },
        },
      },
    }),
  ]);
  const mention = reglages.organisme.mentionTva ?? null;

  const lues = await Promise.all(
    inscriptions.map(async (i) => {
      const depuis = i.entreeLe && i.entreeLe > i.session.debut ? i.entreeLe : i.session.debut;
      const jusqua = i.sortieLe && i.sortieLe < i.session.fin ? i.sortieLe : i.session.fin;
      if (depuis >= au || jusqua < du) return null;
      const finDansExercice = jusqua >= du && jusqua < au;
      let heures = 0;
      if (i.heuresRealisees !== null) {
        heures = finDansExercice ? i.heuresRealisees : 0;
      } else {
        const premier = jourParis(depuis) > jourDebut ? jourParis(depuis) : jourDebut;
        const dernier = jourParis(jusqua) < jourFin ? jourParis(jusqua) : jourFin;
        const temps =
          premier <= dernier
            ? await prisma.tempsLecon.aggregate({
                _sum: { secondes: true },
                where: { userId: i.userId, jour: { gte: premier, lte: dernier }, lecon: { module: { formationId: i.session.formation.id } } },
              })
            : { _sum: { secondes: 0 } };
        const creneaux = i.signatures
          .filter((s) => s.creneau.debut >= du && s.creneau.debut < au)
          .reduce((t, s) => t + (s.creneau.fin.getTime() - s.creneau.debut.getTime()) / 1000, 0);
        heures = quart((temps._sum.secondes ?? 0) + creneaux);
      }
      const type = i.typeStagiaire ?? typeStagiaireDeduit(i.financement);
      return { i, heures, finDansExercice, type };
    }),
  );
  const retenues = lues.filter((l): l is NonNullable<typeof l> => l !== null);

  // ---------- Cadre C ----------
  const produits = new Map<string, { centimes: number; inscriptions: number }>();
  let nonClasses = 0;
  let sansTarif = 0;
  for (const { i, finDansExercice, type } of retenues) {
    if (!finDansExercice) continue;
    if (i.tarifCentimes === null) {
      sansTarif++;
      continue;
    }
    const montant = horsTaxes(i.tarifCentimes, mention);
    const ligne = ligneProduit(i.financement, type);
    if (!ligne) {
      nonClasses += montant;
      continue;
    }
    const p = produits.get(ligne) ?? { centimes: 0, inscriptions: 0 };
    p.centimes += montant;
    p.inscriptions++;
    produits.set(ligne, p);
  }
  const lignesC = LIGNES_C.map((l) => ({ ...l, centimes: produits.get(l.cle)?.centimes ?? 0, inscriptions: produits.get(l.cle)?.inscriptions ?? 0 }));
  // Le Cerfa se remplit en euros : chaque case est arrondie à l'euro, et les totaux sont la somme des cases arrondies
  // (sinon le total recopié pourrait ne pas égaler la somme des lignes)
  const enEuros = (centimes: number) => Math.round(centimes / 100) * 100;
  const totalOrganismes = lignesC.filter((l) => l.cle.startsWith("2")).reduce((t, l) => t + enEuros(l.centimes), 0);
  const totalC = lignesC.reduce((t, l) => t + enEuros(l.centimes), 0) + enEuros(nonClasses);

  // ---------- Cadre F ----------
  const suivies = retenues.filter((r) => r.heures > 0);
  const somme = (liste: typeof suivies) => ({ stagiaires: liste.length, heures: liste.reduce((t, r) => t + r.heures, 0) });
  const lignesF1 = LIGNES_F1.map(({ type, ligne }) => ({
    cle: type,
    ligne,
    libelle: LIBELLES_F1[type],
    ...somme(suivies.filter((r) => r.type === type)),
  }));
  const distance = somme(suivies.filter((r) => r.i.session.modalite !== "PRESENTIEL"));

  const objectifs = LIGNES_F3.map((l) => ({
    cle: l.cle,
    ligne: l.cle,
    libelle: l.libelle,
    note: "note" in l ? l.note : undefined,
    ...somme(suivies.filter((r) => objectifDe(lireFiche(r.i.session.formation.fiche).certification) === l.cle)),
  }));

  const parFormation = new Map<string, { formation: string; certification: string | null; stagiaires: number; heures: number }>();
  for (const r of suivies) {
    const f = r.i.session.formation;
    const e = parFormation.get(f.id) ?? { formation: f.titre, certification: lireFiche(f.fiche).certification ?? null, stagiaires: 0, heures: 0 };
    e.stagiaires++;
    e.heures += r.heures;
    parFormation.set(f.id, e);
  }

  // ---------- Inscriptions incomplètes ----------
  const incompletes: InscriptionIncomplete[] = retenues.flatMap(({ i, type, finDansExercice }) => {
    const manques = [
      finDansExercice && i.tarifCentimes === null ? "tarif" : null,
      type === null ? (i.financement === "CPF" ? "catégorie (CPF : salarié, en recherche d’emploi…)" : "catégorie") : null,
      finDansExercice && i.tarifCentimes !== null && ligneProduit(i.financement, type) === null ? "financement à préciser (Autre)" : null,
    ].filter((m): m is string => m !== null);
    return manques.length
      ? [{ id: i.id, sessionId: i.session.id, nom: i.user.name, session: i.session.nom, formation: i.session.formation.titre, manques }]
      : [];
  });

  return {
    exercice: annee,
    du,
    au: new Date(au.getTime() - JOUR),
    mentionTva: mention,
    horsTaxes: mention !== null,
    produits: { lignes: lignesC, totalOrganismes, total: totalC, nonClasses, sansTarif },
    stagiaires: { lignes: lignesF1, total: somme(suivies), aPreciser: somme(suivies.filter((r) => r.type === null)) },
    distance,
    objectifs: { lignes: objectifs, total: somme(suivies) },
    specialites: [...parFormation.values()].toSorted((a, b) => b.heures - a.heures),
    incompletes,
    retenues: retenues.length,
    sansHeure: retenues.length - suivies.length,
  };
}

// Exercices proposés : de la première session enregistrée à l'année en cours
export async function exercicesDisponibles(maintenant = new Date()) {
  const premiere = await prisma.sessionFormation.findFirst({ orderBy: { debut: "asc" }, select: { debut: true } });
  const enCours = exerciceParDefaut(maintenant) + 1;
  const depuis = premiere ? Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric" }).format(premiere.debut)) : enCours - 1;
  const annees: number[] = [];
  for (let a = enCours; a >= Math.min(depuis, enCours - 1); a--) annees.push(a);
  return annees;
}

const euroArrondi = (centimes: number) => Math.round(centimes / 100);

// Export CSV (tableur français) : une ligne par case calculée, puis les inscriptions incomplètes
export function csvBpf(b: Bpf) {
  const unite = b.horsTaxes ? "€ HT" : "€ TTC (mention de TVA non renseignée)";
  const lignes: Cellule[][] = [
    ["Exercice", `${b.exercice}`, "", "", ""],
    ...b.produits.lignes.map((l): Cellule[] => [`C ${l.ligne}`, l.libelle, euroArrondi(l.centimes), unite, l.note ?? ""]),
    ["C 2", "Total des organismes gestionnaires des fonds (a à h)", euroArrondi(b.produits.totalOrganismes), unite, ""],
    ["C", "Non classés (financement « Autre »)", euroArrondi(b.produits.nonClasses), unite, "à ranger à la main"],
    ["C", "Total des produits calculés", euroArrondi(b.produits.total), unite, `${b.produits.sansTarif} inscription(s) sans tarif non comptées`],
    ...b.stagiaires.lignes.flatMap((l): Cellule[][] => [
      [`F-1 ${l.ligne}`, `${l.libelle} : stagiaires`, l.stagiaires, "stagiaires", ""],
      [`F-1 ${l.ligne}`, `${l.libelle} : heures`, l.heures, "heures", ""],
    ]),
    ["F-1", "À classer : stagiaires", b.stagiaires.aPreciser.stagiaires, "stagiaires", "catégorie à préciser"],
    ["F-1", "À classer : heures", b.stagiaires.aPreciser.heures, "heures", ""],
    ["F-1 (1)", "Total : stagiaires", b.stagiaires.total.stagiaires, "stagiaires", ""],
    ["F-1 (1)", "Total : heures", b.stagiaires.total.heures, "heures", ""],
    ["B", "Formations en tout ou partie à distance : stagiaires", b.distance.stagiaires, "stagiaires", ""],
    ...b.objectifs.lignes.flatMap((l): Cellule[][] => [
      [`F-3 ${l.ligne}`, `${l.libelle} : stagiaires`, l.stagiaires, "stagiaires", l.note ?? ""],
      [`F-3 ${l.ligne}`, `${l.libelle} : heures`, l.heures, "heures", ""],
    ]),
    ...b.specialites.map((s): Cellule[] => [
      `F-4`,
      s.formation,
      s.stagiaires,
      "stagiaires",
      `${String(s.heures).replace(".", ",")} heures ; code de spécialité à choisir`,
    ]),
  ];
  const incompletes: Cellule[][] = b.incompletes.map((i) => ["Incomplète", `${i.nom}, ${i.formation}, ${i.session}`, "", "", i.manques.join(", ")]);
  return csv(["Cadre", "Libellé", "Valeur", "Unité", "Remarque"], [...lignes, ...incompletes]);
}
