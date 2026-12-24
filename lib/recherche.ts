import "server-only";
import { cache } from "react";
import type { TypeLecon } from "@/generated/prisma/enums";
import { accesActif } from "@/lib/acces";
import { sansBacsASable } from "@/lib/bac-a-sable/retrait";
import { prisma } from "@/lib/db";
import { fonctionActive } from "@/lib/fonctions";
import { idOrganisme } from "@/lib/organisme/contexte";
import { dateLongue, numeroDuModule } from "@/lib/formation";
import { PARAMETRE_TEMPS as PARAMETRE_TEMPS_LECTEUR } from "@/lib/lecon-suite";
import { bloquanteAvant } from "@/lib/ordre-lecons";
import { debutAccesFormation, fermeJusquau } from "@/lib/ouverture";
import { filtreLivesEleve } from "@/lib/public-lives";
import type { UtilisateurCourant } from "@/lib/session";
import { moment } from "@/lib/temps";
import { INSECABLE, typographie } from "@/lib/typographie";
import { chapitresDe } from "@/lib/validations/chapitres";

// Recherche dans les formations de l'élève (page /recherche et palette ⌘K) : formations, modules, leçons publiées
// (titre et texte), titres des chapitres des vidéos et rediffusions des lives, avec les règles d'accès et d'ouverture
// du reste du code (lib/formation.ts, lib/ouverture.ts, lib/evenements.ts).
//
// Choix : lecture des leçons accessibles puis filtrage en mémoire, pas de recherche plein texte de Postgres. Les
// extensions `unaccent` et `pg_trgm` existent sur le serveur mais ne sont pas installées dans la base, et le plein texte
// découpe en mots : « formatDate », « $json.name » ou « webhook » au milieu de « webhooks » ne se trouveraient pas. Un
// catalogue entier tient en quelques centaines de kilo-octets (171 leçons en production) : une requête Prisma, puis un
// pliage (minuscules, accents et ligatures retirés) qui garde la position de chaque caractère dans le texte d'origine
// pour surligner. L'index est construit une fois par requête (React.cache), page et action comprises, et gardé
// quelques secondes par compte (INDEX_DUREE_MS) : la palette cherche à chaque pause de frappe.

// Lien vers un moment de la vidéo : le lecteur part de `?t=<secondes>` (lib/lecon-suite.ts), un chapitre trouvé y mène.
const PARAMETRE_TEMPS: string | null = PARAMETRE_TEMPS_LECTEUR;

export const RESULTATS_MAX = 50;

export type Segment = { texte: string; trouve: boolean };

export type GenreResultat = "formation" | "module" | "lecon" | "rediffusion";

export type ResultatRecherche = {
  cle: string;
  genre: GenreResultat;
  href: string;
  titre: Segment[];
  // Type de la leçon (ou de la leçon de la rediffusion)
  typeLecon: TypeLecon | null;
  // Où se trouve le résultat : formation (mot-titre court) et, pour une leçon ou une rediffusion, le titre de son module
  // (« Découverte », « Chapitre 3 : Formules » : son nom, pas seulement son rang, 2026-11-13) ; pour un module, son rang.
  formation: string;
  module: string | null;
  // Rediffusion : date du live
  date: Date | null;
  // Une précision : nombre de modules ou de leçons, leçon de la rediffusion
  detail: string | null;
  // Passage du texte autour des mots trouvés ; null pour une leçon d'un module fermé
  extrait: Segment[] | null;
  // Chapitre de la vidéo dont le titre contient des mots cherchés
  chapitre: { debut: number; moment: string; titre: Segment[] } | null;
  // Module pas encore ouvert : date d'ouverture écrite à l'heure de Paris (« jeudi 5 novembre »)
  ouvreLe: string | null;
  // Leçon fermée par l'ordre du programme : titre de la leçon à terminer d'abord (« S'ouvre après « … » »)
  apres: string | null;
  // Administration seulement : formation, module ou leçon en brouillon
  brouillon: boolean;
};

export type ReponseRecherche = { resultats: ResultatRecherche[]; total: number };

// ——— Pliage : minuscules, sans accents ni ligatures, espaces insécables ramenées à l'espace. `o[i]` : position dans
// le texte d'origine du caractère plié `n[i]`, pour surligner le texte tel qu'il s'affiche.

type Plie = { n: string; o: number[] };
type Champ = { brut: string; plie: Plie };

const MARQUE = /\p{M}/u;
const MARQUES = /\p{M}/gu;
const SPECIAUX: Record<string, string> = {
  œ: "oe",
  Œ: "oe",
  æ: "ae",
  Æ: "ae",
  ß: "ss",
  "’": "'",
  "‘": "'",
  ʼ: "'",
};
const pliage = new Map<string, string>();

function plierCaractere(c: string) {
  let p = pliage.get(c);
  if (p === undefined) {
    // Espaces insécables, fines, cadratines : une espace ordinaire
    p = SPECIAUX[c] ?? (/\s/.test(c) ? " " : c.toLowerCase().normalize("NFD").replace(MARQUES, ""));
    pliage.set(c, p);
  }
  return p;
}

function plier(texte: string): Plie {
  let n = "";
  const o: number[] = [];
  for (let i = 0; i < texte.length; i++) {
    const code = texte.charCodeAt(i);
    if (code < 128) {
      n += code >= 65 && code <= 90 ? String.fromCharCode(code + 32) : texte[i];
      o.push(i);
      continue;
    }
    const largeur = code >= 0xd800 && code <= 0xdbff && i + 1 < texte.length ? 2 : 1;
    const p = plierCaractere(texte.slice(i, i + largeur));
    for (let k = 0; k < p.length; k++) o.push(i);
    n += p;
    i += largeur - 1;
  }
  return { n, o };
}

const champ = (brut: string): Champ => ({ brut, plie: plier(brut) });
const contient = (c: Champ | null | undefined, mot: string) => Boolean(c?.plie.n.includes(mot));

// Mots de la requête, pliés comme les textes ; ponctuation retirée aux bords (« webhook, » « (formatDate) »). Un mot
// d'une lettre est ignoré s'il y en a d'autres. Tous les mots doivent se trouver.
const BORDS = /^[.,;:!?"'()[\]{}<>«»…]+|[.,;:!?"'()[\]{}<>«»…]+$/g;
export function motsDe(requete: string) {
  const mots = [
    ...new Set(
      plier(requete)
        .n.split(/\s+/)
        .map((m) => m.replace(BORDS, ""))
        .filter(Boolean),
    ),
  ];
  const longs = mots.filter((m) => m.length > 1);
  return (longs.length ? longs : mots).slice(0, 8);
}

// ——— Surlignage

// Fin, dans le texte d'origine, d'une occurrence dont le dernier caractère plié vient de `debut` : le caractère entier
// (paire de substitution) et ses accents combinés éventuels.
function finOriginale(brut: string, debut: number) {
  let fin = debut + 1;
  const code = brut.charCodeAt(debut);
  if (code >= 0xd800 && code <= 0xdbff) fin++;
  while (fin < brut.length && MARQUE.test(brut[fin]!)) fin++;
  return fin;
}

// Occurrences de tous les mots, en positions du texte d'origine, triées et fusionnées.
function occurrences(c: Champ, mots: string[]): [number, number][] {
  const { n, o } = c.plie;
  const trouvees: [number, number][] = [];
  for (const mot of mots) {
    for (let i = n.indexOf(mot); i !== -1 && trouvees.length < 2000; i = n.indexOf(mot, i + mot.length)) {
      trouvees.push([o[i]!, finOriginale(c.brut, o[i + mot.length - 1]!)]);
    }
  }
  trouvees.sort((a, b) => a[0] - b[0]);
  const fusion: [number, number][] = [];
  for (const [d, f] of trouvees) {
    const dernier = fusion.at(-1);
    if (dernier && d <= dernier[1]) dernier[1] = Math.max(dernier[1], f);
    else fusion.push([d, f]);
  }
  return fusion;
}

function decouper(brut: string, intervalles: [number, number][], debut = 0, fin = brut.length): Segment[] {
  const segments: Segment[] = [];
  let curseur = debut;
  for (const [d, f] of intervalles) {
    if (f <= curseur || d >= fin) continue;
    const a = Math.max(d, curseur);
    const b = Math.min(f, fin);
    if (a > curseur) segments.push({ texte: brut.slice(curseur, a), trouve: false });
    segments.push({ texte: brut.slice(a, b), trouve: true });
    curseur = b;
  }
  if (curseur < fin) segments.push({ texte: brut.slice(curseur, fin), trouve: false });
  return segments;
}

const surligner = (c: Champ, mots: string[]) => decouper(c.brut, occurrences(c, mots));

// Passage d'environ `largeur` caractères autour des mots trouvés : la fenêtre qui en réunit le plus, coupée entre deux
// mots, avec « … » quand elle ne commence pas ou ne finit pas avec le texte.
const AVANT = 60;
function extraitDe(c: Champ | null, mots: string[], largeur: number): Segment[] | null {
  if (!c) return null;
  const { n, o } = c.plie;
  const parMot = mots.map((mot) => {
    const positions: number[] = [];
    for (let i = n.indexOf(mot); i !== -1 && positions.length < 50; i = n.indexOf(mot, i + mot.length)) positions.push(i);
    return positions;
  });
  const toutes = parMot.flat().sort((a, b) => a - b);
  if (!toutes.length) return null;
  let repere = toutes[0]!;
  let meilleur = 0;
  for (const p of toutes.slice(0, 100)) {
    const d = p - AVANT;
    const reunis = parMot.filter((positions) => positions.some((x) => x >= d && x < d + largeur)).length;
    if (reunis > meilleur) {
      meilleur = reunis;
      repere = p;
    }
    if (reunis === mots.length) break;
  }
  const { brut } = c;
  const origine = o[repere]!;
  let debut = Math.max(0, origine - AVANT);
  let fin = Math.min(brut.length, debut + largeur);
  if (fin - debut < largeur) debut = Math.max(0, fin - largeur);
  if (debut > 0) {
    const espace = brut.indexOf(" ", debut);
    if (espace !== -1 && espace < origine) debut = espace + 1;
  }
  if (fin < brut.length) {
    const espace = brut.lastIndexOf(" ", fin);
    if (espace > origine) fin = espace;
  }
  const segments = decouper(brut, occurrences(c, mots), debut, fin);
  if (debut > 0) segments.unshift({ texte: "…", trouve: false });
  if (fin < brut.length) segments.push({ texte: "…", trouve: false });
  return segments;
}

// Un bac à sable (JSON, lib/validations/bac-a-sable.ts) se lit par son titre et sa consigne, pas par son JSON.
function texteDuBac(json: string) {
  try {
    const bac: unknown = JSON.parse(json);
    if (!bac || typeof bac !== "object") return " ";
    const { titre, consigne } = bac as { titre?: unknown; consigne?: unknown };
    return ` ${[titre, consigne].filter((t): t is string => typeof t === "string" && t.trim() !== "").join(`${INSECABLE}· `)} `;
  } catch {
    // JSON mal formé : la leçon affiche le bloc en erreur (« Ce bac à sable est mal réglé »), la recherche l'ignore.
    return " ";
  }
}

// Texte d'une leçon tel qu'il se lit : syntaxe Markdown retirée (liens et images réduits à leur texte, balises,
// marques de titre, de liste et d'emphase, lignes de tableau), le code gardé tel quel, espaces resserrés.
function texteBrut(md: string) {
  const texte = md
    .replace(/^\s*```bac-a-sable[^\n]*\n([\s\S]*?)^\s*```\s*$/gm, (_, json: string) => texteDuBac(json))
    .replace(/^\s*(```|~~~)[^\n]*$/gm, " ")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\((?:[^()]|\([^)]*\))*\)/g, "$1")
    .replace(/<\/?[a-z][^>\n]*>/gi, " ")
    .replace(/^[\s|:-]*-{3,}[\s|:-]*$/gm, " ")
    // Un titre de section se sépare de la suite par un point médian (« Les trois étapes · Récupérer… »)
    .replace(/^\s{0,3}#{1,6}\s+(.+?)[\s#]*$/gm, `$1${INSECABLE}· `)
    .replace(/^\s{0,3}(?:#{1,6}|>+|[-*+]|\d{1,3}[.)])\s+/gm, "")
    .replace(/\*\*|__|~~|`+/g, "")
    .replace(/\|/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return texte ? typographie(texte) : "";
}

// ——— Index des formations de l'élève, construit une fois par requête

type FormationIndex = {
  slug: string;
  titre: Champ;
  textes: Champ[];
  court: string;
  modules: number;
  lecons: number;
  brouillon: boolean;
  ordre: number;
};
type ModuleIndex = {
  id: string;
  titre: Champ;
  libelle: string;
  ferme: Date | null;
  premiereLecon: string | null;
  lecons: number;
  formation: FormationIndex;
  ordre: number;
};
type LeconIndex = {
  id: string;
  slug: string;
  type: TypeLecon;
  titre: Champ;
  texte: Champ | null;
  chapitres: { debut: number; titre: Champ }[];
  module: ModuleIndex;
  // Leçons dans l'ordre : titre de la leçon à terminer avant celle-ci, sinon null
  apres: string | null;
  brouillon: boolean;
  ordre: number;
};
type RediffusionIndex = { id: string; titre: Champ; description: Champ | null; debut: Date; lecon: LeconIndex; ordre: number };
type Index = { formations: FormationIndex[]; modules: ModuleIndex[]; lecons: LeconIndex[]; rediffusions: RediffusionIndex[] };

// « Chapitre 3 » quand le titre importé porte son numéro (« Chapitre 3 : Formules »), sinon « Module 3 » : comme la
// barre de la leçon.
const MOT_NUMERO = /^[^\p{L}\p{N}]*(module|chapitre|partie|semaine|étape)\s*(\d{1,3})\b/iu;
function libelleDuModule(titre: string, numero: number) {
  const m = titre.match(MOT_NUMERO);
  const mot = m ? `${m[1]!.charAt(0).toUpperCase()}${m[1]!.slice(1).toLowerCase()}` : "Module";
  return `${mot}${INSECABLE}${m ? m[2] : numero}`;
}

const compter = (n: number, mot: string) => `${n}${INSECABLE}${mot}${n > 1 ? "s" : ""}`;
const saisi = (texte: string | null) => (texte?.trim() ? typographie(texte.trim()) : null);

// Index récents, par compte : une saisie dans la palette lance une recherche à chaque pause de frappe, et chacune
// reconstruirait sinon l'index entier (lecture de toutes les leçons, pliage du texte). Gardé INDEX_DUREE_MS : un accès
// retiré, une leçon publiée ou un module ouvert pendant ce temps n'apparaît qu'à l'index suivant. Au plus INDEX_MAX
// comptes à la fois (un index pèse quelques mégaoctets, positions de surlignage comprises), les plus anciens sortent
// d'abord. Tenu en mémoire du processus (un seul serveur) ; la page et l'action peuvent en avoir chacune le leur.
const INDEX_DUREE_MS = 10_000;
const INDEX_MAX = 8;
const indexRecents = new Map<string, { expire: number; index: Promise<Index> }>();

const indexDe = cache((utilisateur: UtilisateurCourant): Promise<Index> => {
  const cle = `${idOrganisme()}:${utilisateur.role}:${utilisateur.id}`;
  const maintenant = Date.now();
  const recent = indexRecents.get(cle);
  if (recent && recent.expire > maintenant) return recent.index;
  for (const [c, e] of indexRecents) if (e.expire <= maintenant) indexRecents.delete(c);
  while (indexRecents.size >= INDEX_MAX) {
    const plusAncien = indexRecents.keys().next();
    if (plusAncien.done) break;
    indexRecents.delete(plusAncien.value);
  }
  const entree = { expire: maintenant + INDEX_DUREE_MS, index: construireIndex(utilisateur) };
  indexRecents.set(cle, entree);
  // Un échec n'est pas gardé : la recherche suivante relit la base. (L'appelant reçoit l'erreur par sa propre promesse.)
  entree.index.catch(() => {
    if (indexRecents.get(cle) === entree) indexRecents.delete(cle);
  });
  return entree.index;
});

async function construireIndex(utilisateur: UtilisateurCourant): Promise<Index> {
  const admin = utilisateur.role === "ADMIN";
  const userId = utilisateur.id;
  const maintenant = new Date();
  // Même règle que lib/formation.ts : un élève voit une formation publiée s'il a un accès actif à l'un de ses tags, ses
  // modules qui ont une leçon publiée et ses leçons publiées ; l'administration voit tout, brouillons compris.
  const lireFormations = prisma.formation.findMany({
    where: admin ? {} : { statut: "PUBLIEE", tags: { some: { acces: { some: { userId, ...accesActif(maintenant) } } } } },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: {
      slug: true,
      titre: true,
      sousTitre: true,
      description: true,
      motTitre: true,
      statut: true,
      ordreImpose: true,
      tags: { select: { acces: { where: { userId, retireLe: null }, select: { debut: true } } } },
      modules: {
        where: admin ? {} : { lecons: { some: { statut: "PUBLIEE" } } },
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        select: {
          id: true,
          titre: true,
          ouvertureJours: true,
          optionnel: true,
          ouvertureLe: true,
          // Ouvert pour cet élève par une automatisation : comme un module commencé
          ouvertures: { where: { userId }, select: { userId: true } },
          lecons: {
            where: admin ? {} : { statut: "PUBLIEE" },
            orderBy: [{ position: "asc" }, { createdAt: "asc" }],
            select: {
              id: true,
              slug: true,
              titre: true,
              type: true,
              statut: true,
              contenuMd: true,
              donnees: true,
              progressions: { where: { userId }, select: { statut: true } },
            },
          },
        },
      },
    },
  });
  // Rediffusions : lives terminés que l'élève voit (lib/public-lives.ts, comme lib/evenements.ts),
  // dont la leçon est parmi les siennes (vérifié plus bas).
  const lireLives = prisma.evenement.findMany({
    where: {
      AND: [admin ? {} : await filtreLivesEleve(userId, maintenant), { fin: { lt: maintenant }, rediffusionLeconId: { not: null } }],
    },
    orderBy: { debut: "desc" },
    take: 200,
    select: { id: true, titre: true, description: true, debut: true, rediffusionLeconId: true },
  });
  const [formations, lives, bacs] = await Promise.all([lireFormations, lireLives, fonctionActive("bacASable")]);

  const index: Index = { formations: [], modules: [], lecons: [], rediffusions: [] };
  let ordre = 0;
  for (const f of formations) {
    const debutAcces = debutAccesFormation(f.tags);
    const formation: FormationIndex = {
      slug: f.slug,
      titre: champ(typographie(f.titre)),
      textes: [saisi(f.sousTitre), saisi(f.description)].filter((t): t is string => t !== null).map(champ),
      court: saisi(f.motTitre) ?? typographie(f.titre),
      modules: f.modules.length,
      // Comme le total de la formation : modules optionnels (bonus) à part
      lecons: f.modules.reduce((total, m) => total + (m.optionnel ? 0 : m.lecons.filter((l) => l.type !== "JALON").length), 0),
      brouillon: f.statut === "BROUILLON",
      ordre: ordre++,
    };
    index.formations.push(formation);
    // Leçons dans l'ordre (lib/ordre-lecons.ts) : même liste que la page de leçon, toutes les leçons publiées de la
    // formation avec l'état de l'élève. L'administration n'est jamais bloquée.
    const ordonnees =
      !admin && f.ordreImpose
        ? f.modules.flatMap((m) =>
            m.lecons.map((l) => ({
              id: l.id,
              slug: l.slug,
              titre: typographie(l.titre),
              type: l.type,
              optionnel: m.optionnel,
              statut: l.progressions[0]?.statut ?? null,
            })),
          )
        : null;
    let numero = 0;
    f.modules.forEach((m, i) => {
      const lu = numeroDuModule(m, i, numero);
      numero = lu.suite;
      // L'administration voit tout ouvert ; un module que l'élève a commencé ne se referme jamais.
      const ferme = admin
        ? null
        : fermeJusquau(m, debutAcces, { maintenant, dejaCommence: m.ouvertures.length > 0 || m.lecons.some((l) => l.progressions.length > 0) });
      const mod: ModuleIndex = {
        id: m.id,
        titre: champ(typographie(m.titre)),
        libelle: m.optionnel ? "Bonus" : libelleDuModule(m.titre, lu.numero),
        ferme,
        premiereLecon: m.lecons[0]?.slug ?? null,
        lecons: m.lecons.filter((l) => l.type !== "JALON").length,
        formation,
        ordre: ordre++,
      };
      index.modules.push(mod);
      for (const l of m.lecons) {
        // Module fermé : comme la page de la leçon, rien du contenu ne sert (ni texte ni chapitres), le titre seul.
        const ouverte = !ferme;
        // Fermée par l'ordre : elle se trouve encore par son texte (l'élève apprend où est le sujet et ce qui l'ouvre),
        // mais le résultat ne montre ni passage ni chapitre.
        const apres = ouverte && ordonnees ? (bloquanteAvant(ordonnees, l.id)?.titre ?? null) : null;
        index.lecons.push({
          id: l.id,
          slug: l.slug,
          type: l.type,
          titre: champ(typographie(l.titre)),
          texte: ouverte && l.contenuMd ? champ(texteBrut(bacs ? l.contenuMd : sansBacsASable(l.contenuMd))) : null,
          chapitres: ouverte && l.type === "VIDEO" ? chapitresDe(l.donnees).map((c) => ({ debut: c.debut, titre: champ(typographie(c.titre)) })) : [],
          module: mod,
          apres,
          brouillon: l.statut === "BROUILLON",
          ordre: ordre++,
        });
      }
    });
  }

  const parId = new Map(index.lecons.map((l) => [l.id, l]));
  for (const live of lives) {
    const lecon = live.rediffusionLeconId ? parId.get(live.rediffusionLeconId) : undefined;
    if (!lecon) continue;
    const description = saisi(live.description);
    index.rediffusions.push({
      id: live.id,
      titre: champ(typographie(live.titre)),
      description: description ? champ(description) : null,
      debut: live.debut,
      lecon,
      ordre: ordre++,
    });
  }
  return index;
}

// ——— Recherche

// Classement : un mot trouvé dans un titre vaut plus que dans un chapitre, qui vaut plus que dans le texte. Le contexte
// (module et formation d'une leçon) peut porter un mot (« make formatDate »), sans rien rapporter, à condition qu'un
// autre mot soit trouvé dans la leçon elle-même.
const POIDS_TITRE = 100;
const POIDS_CHAPITRE = 30;
const POIDS_TEXTE = 10;
// Ordre des résultats : par genre d'abord (formation, puis module, leçon, rediffusion : du plus large au plus précis, une
// formation trouvée par sa description ne se perd plus derrière ses leçons), puis par score, puis par le nombre
// d'occurrences dans le texte et l'ordre du catalogue.
const RANG: Record<GenreResultat, number> = { formation: 0, module: 1, lecon: 2, rediffusion: 3 };

type Niveau = { champs: (Champ | null)[]; poids: number };
type Candidat = { score: number; rang: number; departage: number; ordre: number; construire: () => ResultatRecherche };

function noter(mots: string[], niveaux: Niveau[], contexte: Champ[] = []) {
  let score = 0;
  let propres = 0;
  for (const mot of mots) {
    const niveau = niveaux.find((n) => n.champs.some((c) => contient(c, mot)));
    if (niveau) {
      score += niveau.poids;
      propres++;
    } else if (!contexte.some((c) => contient(c, mot))) {
      return null;
    }
  }
  return propres ? score : null;
}

// Bonus du titre : la requête entière (« signature webhook »), chaque mot pris au début d'un mot du titre (« bac » dans
// « Bacs à sable » plutôt que dans « fallback »), le titre qui commence par le premier mot.
const LETTRE = /[\p{L}\p{N}]/u;
function bonusTitre(mots: string[], titre: Champ) {
  const n = titre.plie.n;
  let bonus = mots.length > 1 && n.includes(mots.join(" ")) ? 50 : 0;
  if (n.startsWith(mots[0]!)) bonus += 2;
  for (const mot of mots) {
    for (let i = n.indexOf(mot); i !== -1; i = n.indexOf(mot, i + 1)) {
      if (i === 0 || !LETTRE.test(n[i - 1]!)) {
        bonus += 3;
        break;
      }
    }
  }
  return bonus;
}

// Départage à score égal : nombre d'occurrences des mots dans le texte (9 au plus).
function occurrencesDans(mots: string[], texte: Champ | null) {
  let nombre = 0;
  if (texte) for (const mot of mots) for (let i = texte.plie.n.indexOf(mot); i !== -1 && nombre < 9; i = texte.plie.n.indexOf(mot, i + mot.length)) nombre++;
  return nombre;
}

const lienLecon = (formation: string, lecon: string) => `/formations/${formation}/${lecon}`;

export async function rechercher(
  utilisateur: UtilisateurCourant,
  requete: string,
  { limite = RESULTATS_MAX, largeurExtrait = 220 }: { limite?: number; largeurExtrait?: number } = {},
): Promise<ReponseRecherche> {
  const mots = motsDe(requete);
  if (!mots.length) return { resultats: [], total: 0 };
  const index = await indexDe(utilisateur);
  const candidats: Candidat[] = [];

  for (const f of index.formations) {
    const score = noter(mots, [
      { champs: [f.titre], poids: POIDS_TITRE },
      { champs: f.textes, poids: POIDS_TEXTE },
    ]);
    if (score === null) continue;
    candidats.push({
      score: score + bonusTitre(mots, f.titre),
      departage: 0,
      rang: RANG.formation,
      ordre: f.ordre,
      construire: () => ({
        ...base(f.court),
        cle: `formation:${f.slug}`,
        genre: "formation",
        href: `/formations/${f.slug}`,
        titre: surligner(f.titre, mots),
        detail: `${compter(f.modules, "module")}${INSECABLE}· ${compter(f.lecons, "leçon")}`,
        extrait: f.textes.map((t) => extraitDe(t, mots, largeurExtrait)).find(Boolean) ?? null,
        brouillon: f.brouillon,
      }),
    });
  }

  for (const m of index.modules) {
    const score = noter(mots, [{ champs: [m.titre], poids: POIDS_TITRE }], [m.formation.titre]);
    if (score === null) continue;
    candidats.push({
      score: score + bonusTitre(mots, m.titre),
      departage: 0,
      rang: RANG.module,
      ordre: m.ordre,
      construire: () => ({
        ...base(m.formation.court),
        cle: `module:${m.id}`,
        genre: "module",
        // Pas de page de module : sa première leçon (la page dit la date d'ouverture d'un module fermé).
        href: m.premiereLecon ? lienLecon(m.formation.slug, m.premiereLecon) : `/formations/${m.formation.slug}`,
        titre: surligner(m.titre, mots),
        module: m.libelle,
        detail: compter(m.lecons, "leçon"),
        ouvreLe: m.ferme ? dateLongue(m.ferme) : null,
        brouillon: m.formation.brouillon,
      }),
    });
  }

  for (const l of index.lecons) {
    const chapitres = l.chapitres.map((c) => c.titre);
    const score = noter(
      mots,
      [
        { champs: [l.titre], poids: POIDS_TITRE },
        { champs: chapitres, poids: POIDS_CHAPITRE },
        { champs: [l.texte], poids: POIDS_TEXTE },
      ],
      [l.module.titre, l.module.formation.titre],
    );
    if (score === null) continue;
    candidats.push({
      score: score + bonusTitre(mots, l.titre),
      departage: occurrencesDans(mots, l.texte),
      rang: RANG.lecon,
      ordre: l.ordre,
      construire: () => {
        // Le chapitre qui réunit le plus de mots, le premier à égalité.
        let chapitre: (typeof l.chapitres)[number] | null = null;
        let meilleur = 0;
        for (const c of l.chapitres) {
          const nombre = mots.filter((mot) => contient(c.titre, mot)).length;
          if (nombre > meilleur) {
            meilleur = nombre;
            chapitre = c;
          }
        }
        const href = lienLecon(l.module.formation.slug, l.slug);
        return {
          ...base(l.module.formation.court),
          cle: `lecon:${l.id}`,
          genre: "lecon",
          href: chapitre && PARAMETRE_TEMPS && !l.apres ? `${href}?${PARAMETRE_TEMPS}=${chapitre.debut}` : href,
          titre: surligner(l.titre, mots),
          typeLecon: l.type,
          module: l.module.titre.brut,
          extrait: l.apres ? null : extraitDe(l.texte, mots, largeurExtrait),
          chapitre: chapitre && !l.apres ? { debut: chapitre.debut, moment: moment(chapitre.debut), titre: surligner(chapitre.titre, mots) } : null,
          ouvreLe: l.module.ferme ? dateLongue(l.module.ferme) : null,
          apres: l.apres,
          brouillon: l.brouillon || l.module.formation.brouillon,
        };
      },
    });
  }

  for (const r of index.rediffusions) {
    const score = noter(mots, [
      { champs: [r.titre], poids: POIDS_TITRE },
      { champs: [r.description], poids: POIDS_TEXTE },
    ]);
    if (score === null) continue;
    candidats.push({
      score: score + bonusTitre(mots, r.titre),
      departage: occurrencesDans(mots, r.description),
      rang: RANG.rediffusion,
      ordre: r.ordre,
      construire: () => ({
        ...base(r.lecon.module.formation.court),
        cle: `rediffusion:${r.id}`,
        genre: "rediffusion",
        href: lienLecon(r.lecon.module.formation.slug, r.lecon.slug),
        titre: surligner(r.titre, mots),
        typeLecon: r.lecon.type,
        module: r.lecon.module.titre.brut,
        date: r.debut,
        detail: r.lecon.titre.brut,
        extrait: extraitDe(r.description, mots, largeurExtrait),
        ouvreLe: r.lecon.module.ferme ? dateLongue(r.lecon.module.ferme) : null,
        apres: r.lecon.apres,
        brouillon: r.lecon.brouillon,
      }),
    });
  }

  candidats.sort((a, b) => a.rang - b.rang || b.score - a.score || b.departage - a.departage || a.ordre - b.ordre);
  return { resultats: candidats.slice(0, limite).map((c) => c.construire()), total: candidats.length };
}

function base(formation: string): Omit<ResultatRecherche, "cle" | "genre" | "href" | "titre"> {
  return { typeLecon: null, formation, module: null, date: null, detail: null, extrait: null, chapitre: null, ouvreLe: null, apres: null, brouillon: false };
}
