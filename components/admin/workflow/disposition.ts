import type { EtapeEditeur, WorkflowEditeur } from "@/lib/automatisations-admin";
import type { Branche, Disposition, TypeEtapeLue } from "@/lib/validations/automatisations";

// Disposition de la toile d'une automatisation (React Flow, 2026-12-18) : où va chaque bloc, chaque « + », chaque fin de
// suite et chaque trait. Calcul pur, sans React ni React Flow, rejoué à chaque changement (mesure d'un bloc, bloc
// déplacé, étape ajoutée) : l'arbre reste celui du moteur (déclencheur, suites, conditions à deux branches), la toile
// le pose de haut en bas, colonne principale centrée sur x = 0, déclencheur en y = 0.
//
// Disposition automatique, puis décalages : un bloc déplacé à la main garde un décalage { dx, dy } par rapport à sa
// place automatique (Automatisation.disposition), si bien qu'une étape ajoutée plus haut pousse aussi les blocs déplacés.
// L'objectif suit le déclencheur, une fin de suite suit le dernier bloc de sa suite (ou sa condition, ou le déclencheur,
// quand la suite est vide), et un « + » se pose sur le trait qu'il coupe, là où ce trait se trouve vraiment.

export type Insertion = { parentId: string | null; branche: Branche | null; position: number; avant: number };

// Exécutions d'une automatisation groupées par étape atteinte et par statut (lecture groupée de la page)
export type Passage = { etapeId: string; statut: "EN_COURS" | "EN_ATTENTE" | "TERMINEE" | "ECHEC" | "ARRETEE"; n: number };
// `atteintes` : étapes où au moins un membre est arrivé (son trait d'arrivée et son nœud s'allument) ; `presents` : membres
// en route sur une étape (en cours, en attente ou en nouvel essai).
export type Parcours = { atteintes: ReadonlySet<string>; presents: ReadonlyMap<string, number> };

export const suite = (etapes: readonly EtapeEditeur[], parentId: string | null, branche: Branche | null) =>
  etapes.filter((e) => e.parentId === parentId && e.branche === branche).toSorted((a, b) => a.ordre - b.ordre);

// Une exécution s'arrête sur l'étape qu'elle fait, qu'elle attend ou qui a échoué, et y reste une fois terminée : elle a donc
// passé chaque étape qui précède celle-ci dans sa suite, chaque condition au-dessus et la branche qui y mène. Le chemin se
// déduit de l'arbre actuel : une étape insérée après coup sur un chemin déjà suivi s'allume aussi (le journal de chaque
// exécution le dirait, au prix d'une lecture lourde).
export function lireParcours(etapes: EtapeEditeur[], passages: Passage[]): Parcours {
  const parId = new Map(etapes.map((e) => [e.id, e]));
  const atteintes = new Set<string>();
  const presents = new Map<string, number>();
  for (const p of passages) {
    if (!p.n || !parId.has(p.etapeId)) continue;
    if (p.statut === "EN_COURS" || p.statut === "EN_ATTENTE") presents.set(p.etapeId, (presents.get(p.etapeId) ?? 0) + p.n);
    let e = parId.get(p.etapeId);
    // Une étape déjà allumée l'a été avec tout ce qui la précède : inutile de remonter plus haut
    while (e && !atteintes.has(e.id)) {
      atteintes.add(e.id);
      for (const avant of suite(etapes, e.parentId, e.branche)) if (avant.ordre < e.ordre) atteintes.add(avant.id);
      e = e.parentId ? parId.get(e.parentId) : undefined;
    }
  }
  return { atteintes, presents };
}

// ---------- Mesures (px de la toile, zoom à 100 %) ----------

export const LARGEUR_BLOC = 292;
// Colonne d'une branche : 332 px au moins, 20 px de part et d'autre de ce qu'elle porte
const LARGEUR_BRANCHE = 332;
const MARGE_BRANCHE = 20;
// Entre deux blocs : 64 px de trait, le « + » au milieu
const ECART = 64;
// Objectif : 12 px sous le déclencheur
const ECART_OBJECTIF = 12;
// Condition : barre des branches 20 px sous le bloc, pastille « Oui » / « Non » (24 px) 16 px plus bas
const DESCENTE_BARRE = 20;
const HAUT_PASTILLE = 16;
const HAUTEUR_PASTILLE = 24;
// Fin d'une suite : 24 px de trait, puis le « + » de 32 px
const ECART_FIN = 24;

export type Taille = { width: number; height: number };
type Rect = { x: number; y: number; width: number; height: number };

// Tailles prises avant la première mesure (la toile reste invisible jusque-là)
const TAILLE_BLOC: Taille = { width: LARGEUR_BLOC, height: 92 };
const TAILLE_OBJECTIF: Taille = { width: 200, height: 28 };
export const TAILLE_AJOUT = 28;
export const TAILLE_FIN = 32;

// ---------- Ce que la toile reçoit ----------

export type DonneesBloc = {
  cle: string;
  type: TypeEtapeLue | "DECLENCHEUR";
  action?: EtapeEditeur["action"];
  titre: string;
  resume: string;
  detail?: string;
  complet: boolean;
  allume: boolean;
  presents: number;
  // Premier bloc d'une branche : « en tête de la branche Oui de « … » » (lu par les lecteurs d'écran, la pastille ne l'est pas)
  contexte?: string;
};
export type DonneesObjectif = { resume: string; complet: boolean };
export type DonneesAjout = { insertion: Insertion; precedent: string | null };
export type DonneesFin = DonneesAjout & { etiquette: boolean };

export type NoeudDispose =
  | { id: string; type: "bloc"; position: { x: number; y: number }; data: DonneesBloc }
  | { id: string; type: "objectif"; position: { x: number; y: number }; data: DonneesObjectif }
  | { id: string; type: "ajout"; position: { x: number; y: number }; data: DonneesAjout }
  | { id: string; type: "fin"; position: { x: number; y: number }; data: DonneesFin };

// `genre` : « suite » (trait coudé à mi-hauteur), « branche » (barre 20 px sous la condition, pastille « Oui » ou « Non »),
// « court » (sans « + » : du déclencheur à l'objectif, vers une fin de suite).
export type GenreTrait = "suite" | "branche" | "court";
export type DonneesTrait = { genre: GenreTrait; parcouru: boolean; pastille: "Oui" | "Non" | null };
export type AreteDisposee = { id: string; source: string; target: string; data: DonneesTrait };

export type Dispose = {
  noeuds: NoeudDispose[];
  aretes: AreteDisposee[];
  // Place automatique (coin haut gauche) de chaque bloc déplaçable, d'où se tire le décalage d'un bloc lâché
  autos: Map<string, { x: number; y: number }>;
  // Cadre de chaque nœud posé (pour recentrer et montrer un bloc)
  rects: Map<string, Rect>;
};

// Géométrie d'un trait, partagée par le trait dessiné (components/admin/workflow/toile.tsx) et le « + » posé dessus :
// hauteur du coude et place du « + » (centre), à partir du bas du nœud de départ et du haut du nœud d'arrivée.
export function coude(genre: GenreTrait, sy: number, ty: number) {
  return genre === "branche" ? sy + DESCENTE_BARRE : (sy + ty) / 2;
}
export function centrePastille(sy: number) {
  return sy + DESCENTE_BARRE + HAUT_PASTILLE + HAUTEUR_PASTILLE / 2;
}
function placeAjout(genre: GenreTrait, sx: number, sy: number, tx: number, ty: number) {
  if (genre === "branche") return { x: tx, y: (sy + DESCENTE_BARRE + HAUT_PASTILLE + HAUTEUR_PASTILLE + ty) / 2 };
  return { x: (sx + tx) / 2, y: coude(genre, sy, ty) };
}

function titreEtape(e: EtapeEditeur, titres: Record<string, { titre: string }>) {
  if (e.type === "ATTENTE") return "Attendre";
  if (e.type === "CONDITION") return "Condition";
  return e.action ? (titres[e.action]?.titre ?? "Action") : "Action";
}

const guillemets = (t: string) => `«\u00a0${t}\u00a0»`;

// `titres` : libellés des actions (ACTION_CHOIX de commun.tsx), passés ici pour garder ce module sans composant
export function disposer({
  workflow,
  parcours,
  tailles,
  decalages,
  titres,
}: {
  workflow: WorkflowEditeur;
  parcours: Parcours;
  tailles: ReadonlyMap<string, Taille>;
  decalages: Disposition;
  titres: Record<string, { titre: string }>;
}): Dispose {
  const etapes = workflow.etapes;
  const taille = (id: string, defaut: Taille) => tailles.get(id) ?? defaut;
  const decalage = (cle: string) => decalages[cle] ?? { dx: 0, dy: 0 };

  // Demi-largeur de ce que porte une suite (blocs, rangées de branches), mémorisée par suite
  const demis = new Map<string, number>();
  function demiSuite(parentId: string | null, branche: Branche | null): number {
    const cle = `${parentId}:${branche}`;
    const connue = demis.get(cle);
    if (connue !== undefined) return connue;
    let demi = LARGEUR_BLOC / 2;
    for (const e of suite(etapes, parentId, branche)) {
      demi = Math.max(demi, taille(e.id, TAILLE_BLOC).width / 2);
      if (e.type === "CONDITION") demi = Math.max(demi, (largeurColonne(e.id, "OUI") + largeurColonne(e.id, "NON")) / 2);
    }
    demis.set(cle, demi);
    return demi;
  }
  const largeurColonne = (conditionId: string, b: Branche) => Math.max(LARGEUR_BRANCHE, 2 * demiSuite(conditionId, b) + 2 * MARGE_BRANCHE);

  const noeuds: NoeudDispose[] = [];
  const aretes: AreteDisposee[] = [];
  const autos = new Map<string, { x: number; y: number }>();
  const rects = new Map<string, Rect>();
  // Bas automatique de chaque nœud (la disposition automatique ne dépend jamais des décalages)
  const basAuto = new Map<string, number>();

  // Un bloc centré sur `cx`, en haut à `y` (place automatique), puis son décalage
  function poser(id: string, cx: number, y: number, t: Taille, ancre: string | null): Rect {
    const auto = { x: cx - t.width / 2, y };
    const d = ancre ? decalage(ancre) : { dx: 0, dy: 0 };
    const r = { x: auto.x + d.dx, y: auto.y + d.dy, ...t };
    rects.set(id, r);
    basAuto.set(id, y + t.height);
    return r;
  }
  const bas = (r: Rect) => ({ x: r.x + r.width / 2, y: r.y + r.height });
  const haut = (r: Rect) => ({ x: r.x + r.width / 2, y: r.y });

  function relier(source: string, target: string, data: DonneesTrait) {
    aretes.push({ id: `${source}->${target}`, source, target, data });
  }

  function bloc(e: EtapeEditeur, contexte?: string): NoeudDispose {
    return {
      id: e.id,
      type: "bloc",
      position: { x: rects.get(e.id)!.x, y: rects.get(e.id)!.y },
      data: {
        cle: e.id,
        type: e.type,
        action: e.action,
        titre: titreEtape(e, titres),
        resume: e.resume,
        complet: !e.problemes.length,
        allume: parcours.atteintes.has(e.id),
        presents: parcours.presents.get(e.id) ?? 0,
        contexte,
      },
    };
  }

  // Une suite d'étapes centrée sur `cx`. `source` : le nœud d'où part son premier trait (déclencheur, objectif ou
  // condition) ; `ancreVide` : le nœud que suit la fin d'une suite vide ; `branche` : pastille du premier trait.
  function placerSuite(parentId: string | null, branche: Branche | null, cx: number, source: string, ancreVide: string, contexteBranche?: string) {
    const liste = suite(etapes, parentId, branche);
    const pastille = branche ? (branche === "OUI" ? "Oui" : "Non") : null;
    // Haut d'où partent les étapes : sous la pastille pour une branche, sous la source sinon
    let curseur = branche ? basAuto.get(source)! + DESCENTE_BARRE + HAUT_PASTILLE + HAUTEUR_PASTILLE : basAuto.get(source)!;
    let precedent = source;
    liste.forEach((e, i) => {
      const t = taille(e.id, TAILLE_BLOC);
      const r = poser(e.id, cx, curseur + ECART, t, e.id);
      autos.set(e.id, { x: cx - t.width / 2, y: curseur + ECART });
      const genre: GenreTrait = i === 0 && branche ? "branche" : "suite";
      const depart = bas(rects.get(precedent)!);
      const arrivee = haut(r);
      const plus = placeAjout(genre, depart.x, depart.y, arrivee.x, arrivee.y);
      noeuds.push({
        id: `ajout:${parentId ?? "racine"}:${branche ?? "-"}:${i}`,
        type: "ajout",
        position: { x: plus.x - TAILLE_AJOUT / 2, y: plus.y - TAILLE_AJOUT / 2 },
        data: { insertion: { parentId, branche, position: i, avant: liste.length - i }, precedent: i === 0 ? null : liste[i - 1]!.resume },
      });
      noeuds.push(bloc(e, i === 0 ? contexteBranche : undefined));
      relier(precedent, e.id, { genre, parcouru: parcours.atteintes.has(e.id), pastille: genre === "branche" ? pastille : null });
      curseur = basAuto.get(e.id)!;
      precedent = e.id;
      if (e.type === "CONDITION") {
        const gauche = largeurColonne(e.id, "OUI");
        const droite = largeurColonne(e.id, "NON");
        const debut = cx - (gauche + droite) / 2;
        placerSuite(e.id, "OUI", debut + gauche / 2, e.id, e.id, `en tête de la branche Oui de ${guillemets(e.resume)}`);
        placerSuite(e.id, "NON", debut + gauche + droite / 2, e.id, e.id, `en tête de la branche Non de ${guillemets(e.resume)}`);
      }
    });
    // Une condition termine toujours sa suite : rien sous ses branches
    if (liste.at(-1)?.type === "CONDITION") return;
    const vide = !liste.length;
    const id = `fin:${parentId ?? "racine"}:${branche ?? "-"}`;
    const t = { width: TAILLE_FIN, height: taille(id, { width: TAILLE_FIN, height: TAILLE_FIN }).height };
    poser(id, cx, curseur + ECART_FIN, t, vide ? (ancreVide === "objectif" ? "declencheur" : ancreVide) : precedent);
    noeuds.push({
      id,
      type: "fin",
      position: { x: rects.get(id)!.x, y: rects.get(id)!.y },
      data: {
        insertion: { parentId, branche, position: liste.length, avant: 0 },
        precedent: liste.at(-1)?.resume ?? null,
        etiquette: vide && parentId !== null,
      },
    });
    relier(precedent, id, { genre: vide && branche ? "branche" : "court", parcouru: false, pastille: vide ? pastille : null });
  }

  // Déclencheur (allumé dès qu'un membre a commencé le parcours), objectif, puis la suite principale
  const d = workflow.declencheur;
  const tDecl = taille("declencheur", TAILLE_BLOC);
  poser("declencheur", 0, 0, tDecl, "declencheur");
  autos.set("declencheur", { x: -tDecl.width / 2, y: 0 });
  noeuds.push({
    id: "declencheur",
    type: "bloc",
    position: { x: rects.get("declencheur")!.x, y: rects.get("declencheur")!.y },
    data: {
      cle: "declencheur",
      type: "DECLENCHEUR",
      titre: "Déclencheur",
      resume: d.resume,
      detail: d.audience,
      complet: !d.problemes.length,
      allume: parcours.atteintes.size > 0,
      presents: 0,
    },
  });
  let source = "declencheur";
  if (workflow.objectif) {
    const o = workflow.objectif;
    const t = taille("objectif", TAILLE_OBJECTIF);
    poser("objectif", 0, tDecl.height + ECART_OBJECTIF, t, "declencheur");
    noeuds.push({
      id: "objectif",
      type: "objectif",
      position: { x: rects.get("objectif")!.x, y: rects.get("objectif")!.y },
      data: { resume: o.resume, complet: !o.problemes.length },
    });
    const premiere = suite(etapes, null, null)[0];
    relier("declencheur", "objectif", { genre: "court", parcouru: premiere ? parcours.atteintes.has(premiere.id) : false, pastille: null });
    source = "objectif";
  }
  placerSuite(null, null, 0, source, source);

  // Le chemin parcouru se dessine par-dessus les traits neutres qu'il croise (barre d'une condition) : en dernier
  aretes.sort((a, b) => Number(a.data.parcouru) - Number(b.data.parcouru));
  return { noeuds, aretes, autos, rects };
}

// Étendue des nœuds posés, pour « Recentrer » : centre de la colonne du déclencheur, haut, et plus grand écart de part et
// d'autre de ce centre
export function etendue(rects: ReadonlyMap<string, Rect>) {
  const decl = rects.get("declencheur");
  const centre = decl ? decl.x + decl.width / 2 : 0;
  let gauche = centre;
  let droite = centre;
  let hautMin = decl?.y ?? 0;
  for (const r of rects.values()) {
    gauche = Math.min(gauche, r.x);
    droite = Math.max(droite, r.x + r.width);
    hautMin = Math.min(hautMin, r.y);
  }
  return { centre, gauche, droite, haut: hautMin, demi: Math.max(centre - gauche, droite - centre) };
}
