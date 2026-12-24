import { z } from "zod";
import { FINE, INSECABLE } from "@/lib/typographie";
import { competenceGrilleSchema, grilleSchema } from "@/lib/validations/jury";

// Grille d'évaluation créée en collant un tableau depuis un tableur (fenêtre « Nouvelle grille », lot A des épreuves de
// certification avec jury). Pur, sans `server-only` : la fenêtre l'appelle à chaque frappe pour l'aperçu
// (« 9 compétences × 3 critères »), le serveur le rejoue à la création.
//
// Ce qu'on colle :
// - des valeurs séparées par des tabulations (copie de Google Sheets, Excel, Numbers), les cellules sur plusieurs lignes
//   entre guillemets (guillemet doublé à l'intérieur) ; sans tabulation, repli sur le point-virgule (CSV à la française) ;
// - trois colonnes : code, compétence, critère (une ligne par critère) ; ou deux : compétence et critère, les codes
//   donnés alors dans l'ordre (C1, C2…), ou lus en tête de l'intitulé (« C1 - Analyser le besoin », « Compétence 2 : … ») ;
// - une ligne d'en-tête reconnue à ses mots (code, compétence, critère…) est ignorée, et ses colonnes sont suivies dans
//   l'ordre où elle les nomme ;
// - code et compétence vides (cellules fusionnées du tableur) : suite de la compétence au-dessus ; la même compétence
//   répétée sur chaque ligne aussi ;
// - au plus 30 compétences et 12 critères par compétence (bornes et messages de grilleSchema, lib/validations/jury.ts).

export const MAX_COMPETENCES = 30;
export const MAX_TABLEAU = 100_000;

export type CompetenceCollee = { code: string; intitule: string; criteres: string[] };
export type AnalyseTableau = {
  competences: CompetenceCollee[];
  avertissements: string[];
  erreurs: string[];
  // En-tête reconnue (ses cellules, telles quelles), sinon null
  entete: string[] | null;
};

const VIDE: AnalyseTableau = { competences: [], avertissements: [], erreurs: [], entete: null };

// Découpe le texte en lignes et cellules. `guillemets` faux : les guillemets restent du texte (repli quand un guillemet
// ouvert ne se ferme jamais).
function cellules(texte: string, separateur: string, guillemets: boolean): { lignes: string[][]; ouvert: boolean } {
  const lignes: string[][] = [];
  let ligne: string[] = [];
  let cellule = "";
  let dansGuillemets = false;
  let debut = true;
  const finirLigne = () => {
    ligne.push(cellule);
    lignes.push(ligne);
    ligne = [];
    cellule = "";
    debut = true;
  };
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i];
    if (dansGuillemets) {
      if (c !== '"') cellule += c;
      else if (texte[i + 1] === '"') {
        cellule += '"';
        i++;
      } else dansGuillemets = false;
      continue;
    }
    if (guillemets && c === '"' && debut) {
      dansGuillemets = true;
      debut = false;
    } else if (c === separateur) {
      ligne.push(cellule);
      cellule = "";
      debut = true;
    } else if (c === "\r") {
      if (texte[i + 1] !== "\n") finirLigne();
    } else if (c === "\n") finirLigne();
    else {
      cellule += c;
      debut = false;
    }
  }
  if (cellule !== "" || ligne.length) finirLigne();
  return { lignes, ouvert: dansGuillemets };
}

// Espaces et retours à la ligne d'une cellule ramenés à une espace ; puce de liste retirée en tête d'un critère
const nettoyer = (s: string | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
const sansPuce = (s: string) => s.replace(/^[\u2022\u00b7\u25aa\u25e6\u2023*\u2010-\u2014-]\s+/, "").trim();
const cle = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("fr");

// Mots d'une ligne d'en-tête (sans accents, en minuscules)
const ENTETE_CODE = /^(code|n°|no|num|numero|ref|reference|id)(?![a-z])/;
const ENTETE_COMPETENCE = /(competence|intitule|capacite|activite)/;
const ENTETE_CRITERE = /(critere|indicateur|observable)/;

// Une ligne d'en-tête nomme ses colonnes (« Code », « Compétence », « Critères d'évaluation ») : des mots courts, sans
// chiffre ; une ligne de données a un code (« C1 ») ou un numéro, jamais lue comme en-tête.
function lireEntete(ligne: string[]): { code: number | null; competence: number; critere: number } | null {
  const valeurs = ligne.map((c) => cle(nettoyer(c)));
  if (valeurs.some((v) => v.length > 40 || /\d/.test(v))) return null;
  const critere = valeurs.findIndex((v) => ENTETE_CRITERE.test(v));
  // « Code compétence » nomme la colonne des codes, pas celle des intitulés
  const intitule = valeurs.findIndex((v, i) => i !== critere && ENTETE_COMPETENCE.test(v) && !ENTETE_CODE.test(v));
  const competence = intitule >= 0 ? intitule : valeurs.findIndex((v, i) => i !== critere && ENTETE_COMPETENCE.test(v));
  if (critere < 0 || competence < 0) return null;
  // La colonne « Code » d'abord, plutôt qu'un numéro de ligne (« N° »)
  const libre = (i: number) => i !== critere && i !== competence;
  const nommee = valeurs.findIndex((v, i) => libre(i) && v.startsWith("code"));
  const code = nommee >= 0 ? nommee : valeurs.findIndex((v, i) => libre(i) && ENTETE_CODE.test(v));
  return { code: code < 0 ? null : code, competence, critere };
}

// Code lu en tête d'un intitulé : « C1 - Analyser… », « C 2. Concevoir… », « BC02.1 : … », « Compétence 3 : … »
function codeEnTete(intitule: string): { code: string; intitule: string } | null {
  const numerote = intitule.match(/^comp[ée]tence\s+(\d{1,3})\s*[-\u2013\u2014:.)]\s*(.+)$/i);
  if (numerote) return { code: `C${numerote[1]}`, intitule: numerote[2].trim() };
  const code = intitule.match(/^([A-Za-z]{1,4}\s?\d{1,3}(?:[.-]\d{1,3})*)\s*(?:[-\u2013\u2014:.)]\s*|\s+)(\S.{2,})$/);
  if (!code) return null;
  return { code: code[1].replace(/\s/g, ""), intitule: code[2].trim() };
}

const pluriel = (n: number, mot: string) => `${n}${INSECABLE}${mot}${n > 1 ? "s" : ""}`;

export function analyserTableau(texte: string): AnalyseTableau {
  if (!texte.trim()) return VIDE;
  const avertissements: string[] = [];
  const erreurs: string[] = [];

  const separateur = texte.includes("\t") ? "\t" : texte.includes(";") ? ";" : null;
  if (!separateur)
    return {
      ...VIDE,
      erreurs: [`Une seule colonne lue${FINE}: collez au moins deux colonnes côte à côte, la compétence et le critère.`],
    };

  let lues = cellules(texte, separateur, true);
  if (lues.ouvert) {
    avertissements.push(`Un guillemet ouvert ne se ferme pas${FINE}: les guillemets sont lus comme du texte.`);
    lues = cellules(texte, separateur, false);
  }
  // Lignes non vides, avec leur rang dans le tableau (1 pour la première ligne collée)
  const lignes = lues.lignes.map((l, i) => ({ rang: i + 1, l })).filter(({ l }) => l.some((c) => nettoyer(c) !== ""));
  if (!lignes.length) return VIDE;

  const entete = lireEntete(lignes[0].l);
  const largeur = Math.max(...lignes.map(({ l }) => l.length));
  let colonnes: { code: number | null; competence: number; critere: number };
  if (entete) colonnes = entete;
  else if (largeur >= 3) colonnes = { code: 0, competence: 1, critere: 2 };
  else colonnes = { code: null, competence: 0, critere: 1 };
  const donnees = entete ? lignes.slice(1) : lignes;

  const utilisees = new Set([colonnes.code, colonnes.competence, colonnes.critere].filter((c): c is number => c !== null));
  if (donnees.some(({ l }) => l.some((c, i) => !utilisees.has(i) && nettoyer(c) !== "")))
    avertissements.push(entete ? "Colonnes sans en-tête reconnu ignorées." : "Colonnes au-delà de la troisième ignorées.");

  const competences: CompetenceCollee[] = [];
  const parCode = new Map<string, CompetenceCollee>();
  let courante: CompetenceCollee | null = null;
  const codesDonnes: string[] = [];
  const reprises = new Set<string>();

  for (const { rang, l } of donnees) {
    let code = colonnes.code === null ? "" : nettoyer(l[colonnes.code]);
    let intitule = nettoyer(l[colonnes.competence]);
    const critere = sansPuce(nettoyer(l[colonnes.critere]));
    if (!code && !intitule && !critere) continue;

    if (!code && intitule) {
      const lu = codeEnTete(intitule);
      if (lu) ({ code, intitule } = lu);
    }

    let cible: CompetenceCollee | null;
    if (!code && !intitule) {
      cible = courante;
      if (!cible) {
        erreurs.push(`Ligne ${rang}${FINE}: critère sans compétence au-dessus.`);
        continue;
      }
    } else if (code) {
      cible = parCode.get(cle(code)) ?? null;
      if (cible && intitule && cle(intitule) !== cle(cible.intitule) && cible.intitule)
        avertissements.push(`Ligne ${rang}${FINE}: autre intitulé pour ${cible.code}, le premier est gardé.`);
      if (cible && !cible.intitule && intitule) cible.intitule = intitule;
    } else {
      // Sans code : la compétence au-dessus si l'intitulé est le même, une compétence déjà lue plus haut, sinon une nouvelle
      cible = competences.find((c) => cle(c.intitule) === cle(intitule)) ?? null;
    }

    if (!cible) {
      cible = { code, intitule, criteres: [] };
      competences.push(cible);
      if (code) parCode.set(cle(code), cible);
    } else if (cible !== courante && !reprises.has(cible.code || cible.intitule)) {
      reprises.add(cible.code || cible.intitule);
      avertissements.push(`Ligne ${rang}${FINE}: ${cible.code || cible.intitule} revient plus bas, ses critères y sont ajoutés.`);
    }
    courante = cible;
    if (critere) cible.criteres.push(critere);
  }

  // Codes manquants : C1, C2… dans l'ordre, sans reprendre un code déjà lu
  let suivant = 1;
  for (const c of competences) {
    if (c.code) continue;
    while (parCode.has(cle(`C${suivant}`))) suivant++;
    c.code = `C${suivant}`;
    parCode.set(cle(c.code), c);
    codesDonnes.push(c.code);
  }
  if (codesDonnes.length)
    avertissements.push(
      codesDonnes.length === competences.length
        ? `Codes donnés dans l’ordre${FINE}: ${codesDonnes[0]} à ${codesDonnes[codesDonnes.length - 1]}.`
        : `Codes manquants donnés dans l’ordre${FINE}: ${codesDonnes.join(", ")}.`,
    );

  if (competences.length > MAX_COMPETENCES) erreurs.push(`${MAX_COMPETENCES} compétences au plus (${competences.length} collées).`);
  // Chaque compétence passe le schéma de l'éditeur : mêmes bornes et mêmes messages
  for (const c of competences) {
    const lu = competenceGrilleSchema.safeParse({ code: c.code, intitule: c.intitule, criteres: c.criteres.map((texte) => ({ texte })) });
    if (lu.success) continue;
    const vus = new Set<string>();
    for (const probleme of lu.error.issues) {
      const [champ, rang] = probleme.path;
      const ou = champ === "criteres" && typeof rang === "number" ? `${c.code}, critère ${rang + 1}` : c.code;
      const message = `${ou}${FINE}: ${probleme.message}`;
      if (!vus.has(message)) erreurs.push(message);
      vus.add(message);
    }
  }

  return {
    competences,
    avertissements,
    erreurs,
    entete: entete ? lignes[0].l.map(nettoyer).filter(Boolean) : null,
  };
}

// « 9 compétences × 3 critères » quand toutes en ont autant, sinon « 9 compétences, 27 critères »
export function resumeCompetences(criteresParCompetence: readonly number[]): string {
  const n = criteresParCompetence.length;
  if (!n) return "Aucune compétence";
  const total = criteresParCompetence.reduce((a, b) => a + b, 0);
  const premier = criteresParCompetence[0];
  if (premier > 0 && criteresParCompetence.every((c) => c === premier)) return `${pluriel(n, "compétence")} × ${pluriel(premier, "critère")}`;
  return `${pluriel(n, "compétence")}, ${pluriel(total, "critère")}`;
}

// ---------- Fenêtre « Nouvelle grille » ----------

// En-tête de la grille (mêmes règles que l'éditeur, grilleSchema) et le tableau collé, facultatif. `.pick()` est refusé
// par Zod sur un objet qui porte des contrôles : les champs sont repris un à un, le contrôle du numéro aussi.
const champs = grilleSchema.shape;
export const nouvelleGrilleSchema = z
  .object({
    titre: champs.titre,
    certificationType: champs.certificationType,
    certificationCode: champs.certificationCode,
    certificationIntitule: champs.certificationIntitule,
    blocCode: champs.blocCode,
    blocIntitule: champs.blocIntitule,
    tableau: z.string().max(MAX_TABLEAU, `Tableau trop long${FINE}: 100${INSECABLE}000 caractères au plus.`).optional(),
  })
  .superRefine((g, ctx) => {
    if ((g.certificationType === "RNCP" || g.certificationType === "RS") && g.certificationCode && !/^\d{1,10}$/.test(g.certificationCode))
      ctx.addIssue({ code: "custom", path: ["certificationCode"], message: `Le numéro compte des chiffres seulement (ex.${FINE}: 41143).` });
  });

export type EntreeNouvelleGrille = z.input<typeof nouvelleGrilleSchema>;
export type NouvelleGrilleValidee = z.output<typeof nouvelleGrilleSchema>;
