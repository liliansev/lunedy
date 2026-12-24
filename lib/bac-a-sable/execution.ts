// Exécution du code de l'élève (expressions et nœud Code), dans le navigateur seulement.
// Un Web Worker neuf par exécution, créé depuis un Blob : ni DOM, ni cookies, ni réseau (fetch et consorts sont
// retirés avant le code de l'élève), et rien ne survit d'une exécution à l'autre. Au-delà du délai, terminate().
import type { Item } from "@/lib/bac-a-sable/json";
import { FINE } from "@/lib/typographie";

export type LigneConsole = { niveau: "log" | "info" | "warn" | "error"; texte: string };

// Erreur levée par le code : nom et message bruts du navigateur (affichés sans la pile), ligne quand on la connaît.
// `bac` : erreur écrite par le bac à sable lui-même, en français.
export type ErreurExecution = { nom: string; message: string; ligne?: number; bac?: boolean };

export type GenreValeur = "texte" | "nombre" | "booleen" | "objet" | "tableau" | "null" | "vide" | "date" | "fonction";

export type ResultatExpression = {
  // Une seule {{ }} sans texte autour : la valeur brute, comme n8n ; sinon un texte.
  seule: boolean;
  genre: GenreValeur;
  texte: string;
  valeur?: unknown;
  // Expressions qui valent undefined (souvent un nom de champ mal écrit).
  vides: string[];
};

export type Issue<T> = { ok: true; resultat: T; duree: number } | { ok: false; delai: boolean; erreur: ErreurExecution };

export type Tache<T> = { promesse: Promise<Issue<T> | null>; annuler: () => void };

// Délai du code de l'élève, compté à partir du moment où il démarre (le Worker lui-même met quelques ms à naître).
export const DELAI_EXECUTION = 1000;
const DELAI_DEMARRAGE = 5000;
const LIGNES_CONSOLE = 200;

// Code du Worker, en JavaScript simple (pas de transpilation) : il ne doit dépendre de rien.
const SOURCE = String.raw`
"use strict";
var envoyer = self.postMessage.bind(self);

// Plus de réseau ni de stockage pour le code de l'élève : retirés de l'objet global et de ses prototypes.
(function () {
  var interdits = ["fetch", "XMLHttpRequest", "WebSocket", "WebSocketStream", "EventSource", "importScripts", "indexedDB",
    "caches", "BroadcastChannel", "Worker", "SharedWorker", "WebTransport", "cookieStore"];
  var objet = self;
  while (objet && objet !== Object.prototype) {
    for (var i = 0; i < interdits.length; i++) {
      if (Object.prototype.hasOwnProperty.call(objet, interdits[i])) {
        try { Object.defineProperty(objet, interdits[i], { value: undefined, writable: false, configurable: false }); } catch (e) {}
      }
    }
    objet = Object.getPrototypeOf(objet);
  }
})();

function ErreurBac(message) { this.message = message; }

// Quelques fonctions d'extension de n8n (chaînes, nombres, tableaux, objets).
function definir(proto, nom, fn) {
  Object.defineProperty(proto, nom, { value: fn, writable: true, configurable: true, enumerable: false });
}
function nombres(liste) { return liste.filter(function (v) { return typeof v === "number" && !isNaN(v); }); }
definir(String.prototype, "isEmpty", function () { return this.length === 0; });
definir(String.prototype, "isNotEmpty", function () { return this.length > 0; });
definir(String.prototype, "toTitleCase", function () {
  return this.replace(/(^|[\s\-'’(])(\p{L})/gu, function (m, avant, lettre) { return avant + lettre.toUpperCase(); });
});
definir(String.prototype, "toSentenceCase", function () {
  return this.toLowerCase().replace(/(^\s*|[.!?]\s+)(\p{L})/gu, function (m, avant, lettre) { return avant + lettre.toUpperCase(); });
});
definir(String.prototype, "toSnakeCase", function () {
  return this.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
});
definir(String.prototype, "replaceSpecialChars", function () { return this.normalize("NFD").replace(/[̀-ͯ]/g, ""); });
definir(String.prototype, "toNumber", function () { return Number(this.replace(",", ".")); });
definir(String.prototype, "isNumeric", function () { return this.trim() !== "" && !isNaN(Number(this)); });
definir(String.prototype, "isEmail", function () { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this); });
definir(String.prototype, "extractEmail", function () { var m = this.match(/[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+/); return m ? m[0] : undefined; });
definir(String.prototype, "removeTags", function () { return this.replace(/<[^>]*>/g, ""); });
definir(String.prototype, "urlEncode", function () { return encodeURIComponent(this); });
definir(String.prototype, "urlDecode", function () { return decodeURIComponent(this); });
definir(Number.prototype, "round", function (decimales) { var f = Math.pow(10, decimales || 0); return Math.round(this * f) / f; });
definir(Number.prototype, "floor", function () { return Math.floor(this); });
definir(Number.prototype, "ceil", function () { return Math.ceil(this); });
definir(Number.prototype, "isEven", function () { return this % 2 === 0; });
definir(Number.prototype, "isOdd", function () { return Math.abs(this % 2) === 1; });
definir(Number.prototype, "format", function (langue, options) { return this.toLocaleString(langue, options); });
definir(Array.prototype, "isEmpty", function () { return this.length === 0; });
definir(Array.prototype, "isNotEmpty", function () { return this.length > 0; });
definir(Array.prototype, "first", function () { return this[0]; });
definir(Array.prototype, "last", function () { return this[this.length - 1]; });
definir(Array.prototype, "sum", function () { return nombres(this).reduce(function (a, b) { return a + b; }, 0); });
definir(Array.prototype, "average", function () { var n = nombres(this); return n.length ? n.reduce(function (a, b) { return a + b; }, 0) / n.length : undefined; });
definir(Array.prototype, "min", function () { var n = nombres(this); return n.length ? Math.min.apply(null, n) : undefined; });
definir(Array.prototype, "max", function () { var n = nombres(this); return n.length ? Math.max.apply(null, n) : undefined; });
definir(Array.prototype, "pluck", function () {
  var champs = Array.prototype.slice.call(arguments);
  return this.map(function (o) {
    if (o === null || typeof o !== "object") return undefined;
    if (champs.length === 1) return o[champs[0]];
    var r = {}; champs.forEach(function (c) { r[c] = o[c]; }); return r;
  });
});
definir(Array.prototype, "removeDuplicates", function () {
  var vus = new Set();
  return this.filter(function (v) { var cle = JSON.stringify(v); if (vus.has(cle)) return false; vus.add(cle); return true; });
});
definir(Array.prototype, "compact", function () { return this.filter(function (v) { return v !== null && v !== undefined && v !== ""; }); });
definir(Array.prototype, "chunk", function (taille) {
  var r = []; var t = Math.max(1, taille || 1);
  for (var i = 0; i < this.length; i += t) r.push(this.slice(i, i + t));
  return r;
});
definir(Object.prototype, "isEmpty", function () { return Object.keys(this).length === 0; });
definir(Object.prototype, "isNotEmpty", function () { return Object.keys(this).length > 0; });
definir(Object.prototype, "hasField", function (nom) { return Object.prototype.hasOwnProperty.call(this, nom); });
definir(Object.prototype, "keys", function () { return Object.keys(this); });
definir(Object.prototype, "values", function () { return Object.values(this); });

function $if(condition, siVrai, siFaux) { return condition ? siVrai : siFaux; }
function $ifEmpty(valeur, defaut) {
  var vide = valeur === undefined || valeur === null || valeur === "" ||
    (Array.isArray(valeur) && valeur.length === 0) || (typeof valeur === "object" && Object.keys(valeur).length === 0);
  return vide ? defaut : valeur;
}

function enTexte(v) {
  if (typeof v === "string") return v;
  if (v === undefined) return "undefined";
  if (typeof v === "function") return "[Fonction]";
  if (v instanceof Error) return v.name + ": " + v.message;
  try { var j = JSON.stringify(v, null, 2); return j === undefined ? String(v) : j; } catch (e) { return String(v); }
}

var lignes = 0;
function journal(niveau) {
  return function () {
    lignes++;
    if (lignes > ${LIGNES_CONSOLE} + 1) return;
    var texte = lignes > ${LIGNES_CONSOLE} ? "…" : Array.prototype.map.call(arguments, enTexte).join(" ");
    envoyer({ genre: "console", ligne: { niveau: niveau, texte: texte.length > 5000 ? texte.slice(0, 5000) + "…" : texte } });
  };
}
var consoleEleve = { log: journal("log"), info: journal("info"), debug: journal("log"), table: journal("log"), warn: journal("warn"), error: journal("error") };

function dates() {
  var maintenant = new Date();
  var aujourdhui = new Date(maintenant);
  aujourdhui.setHours(0, 0, 0, 0);
  return { now: maintenant, today: aujourdhui };
}

// Valeur d'une expression : son genre, son texte affiché et une copie JSON pour la comparer à l'attendu.
function decrire(v) {
  if (v === undefined) return { genre: "vide", texte: "undefined" };
  if (v === null) return { genre: "null", texte: "null", valeur: null };
  if (typeof v === "string") return { genre: "texte", texte: v, valeur: v };
  if (typeof v === "number") return { genre: "nombre", texte: String(v), valeur: isFinite(v) ? v : null };
  if (typeof v === "bigint") return { genre: "nombre", texte: String(v), valeur: String(v) };
  if (typeof v === "boolean") return { genre: "booleen", texte: String(v), valeur: v };
  if (typeof v === "function") return { genre: "fonction", texte: "[Fonction]" };
  if (v instanceof Date) return { genre: "date", texte: isNaN(v.getTime()) ? "Invalid Date" : v.toISOString(), valeur: isNaN(v.getTime()) ? null : v.toISOString() };
  try {
    var json = JSON.stringify(v, null, 2);
    return { genre: Array.isArray(v) ? "tableau" : "objet", texte: json, valeur: JSON.parse(json) };
  } catch (e) {
    return { genre: "objet", texte: String(v) };
  }
}

function dansTexte(v) {
  if (v === undefined || v === null) return "";
  if (typeof v === "string") return v;
  if (v instanceof Date) return isNaN(v.getTime()) ? "Invalid Date" : v.toISOString();
  if (typeof v === "function") return "[Fonction]";
  if (typeof v === "object") { try { return JSON.stringify(v); } catch (e) { return String(v); } }
  return String(v);
}

function evaluerExpression(modele, items) {
  var item = items[0] || { json: {} };
  var input = {
    item: item, params: {},
    first: function () { return items[0]; },
    last: function () { return items[items.length - 1]; },
    all: function () { return items; }
  };
  var d = dates();
  var morceaux = [];
  var motif = /\{\{([\s\S]*?)\}\}/g;
  var fin = 0;
  var m;
  while ((m = motif.exec(modele))) {
    if (m.index > fin) morceaux.push({ texte: modele.slice(fin, m.index) });
    morceaux.push({ code: m[1] });
    fin = motif.lastIndex;
  }
  if (modele.slice(fin).indexOf("{{") !== -1) throw new ErreurBac("Il manque les accolades fermantes }} d’une expression.");
  if (fin < modele.length) morceaux.push({ texte: modele.slice(fin) });
  var vides = [];
  var valeurs = morceaux.map(function (p) {
    if (p.code === undefined) return p;
    var source = p.code.trim();
    if (!source) throw new ErreurBac("Une expression {{ }} est vide\u202f: écrivez quelque chose entre les accolades.");
    var f = new Function("$json", "$input", "$now", "$today", "$if", "$ifEmpty", "return (" + source + "\n);");
    var v = f(item.json, input, d.now, d.today, $if, $ifEmpty);
    if (v && typeof v.then === "function") throw new ErreurBac("Une expression ne peut pas attendre de résultat (await, Promise)\u202f: réservez-les au nœud Code.");
    if (v === undefined) vides.push(source);
    return { code: source, valeur: v };
  });
  if (morceaux.length === 1 && morceaux[0].code !== undefined) {
    var r = decrire(valeurs[0].valeur);
    r.seule = true; r.vides = vides;
    return r;
  }
  var texte = valeurs.map(function (p) { return p.code === undefined ? p.texte : dansTexte(p.valeur); }).join("");
  return { seule: false, genre: "texte", texte: texte, valeur: texte, vides: vides };
}

var AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

// Nœud Code, mode « Run Once for All Items » : $input.all() ou items en entrée, une liste d'items en sortie.
async function executerCode(code, items) {
  var input = {
    params: {},
    first: function () { return items[0]; },
    last: function () { return items[items.length - 1]; },
    all: function () { return items; }
  };
  Object.defineProperty(input, "item", { get: function () {
    throw new ErreurBac("$input.item n’existe pas en mode «\u202fRun Once for All Items\u202f»\u202f: parcourez $input.all(), ou prenez $input.first().");
  } });
  var d = dates();
  var f = new AsyncFunction("$input", "items", "$now", "$today", "console", "$if", "$ifEmpty", code);
  envoyer({ genre: "debut" });
  var r = await f(input, items, d.now, d.today, consoleEleve, $if, $ifEmpty);
  if (r === undefined) throw new ErreurBac("Le code ne renvoie rien\u202f: terminez par return, par exemple return $input.all();");
  if (r === null || typeof r !== "object") throw new ErreurBac("Le code doit renvoyer une liste d’items, par exemple return [{ json: { total: 3 } }]. Il a renvoyé\u202f: " + enTexte(r).slice(0, 80));
  var liste = Array.isArray(r) ? r : [r];
  var sortie = liste.map(function (it, i) {
    if (it === null || typeof it !== "object" || Array.isArray(it)) throw new ErreurBac("L’item n°\u00a0" + (i + 1) + " renvoyé n’est pas un objet\u202f: chaque item a la forme { json: { … } }.");
    if (!Object.prototype.hasOwnProperty.call(it, "json")) return { json: it };
    if (it.json === null || typeof it.json !== "object" || Array.isArray(it.json)) throw new ErreurBac("La clé json de l’item n°\u00a0" + (i + 1) + " doit contenir un objet { … }.");
    return it;
  });
  try {
    return JSON.parse(JSON.stringify(sortie));
  } catch (e) {
    throw new ErreurBac("La sortie ne se convertit pas en JSON (référence circulaire\u202f?).");
  }
}

// Ligne de l'erreur dans le code de l'élève : le corps d'une fonction créée par new Function commence à la ligne 3.
function ligneDe(pile) {
  var m = /(?:<anonymous>|> (?:Async)?Function):(\d+):\d+/.exec(String(pile || ""));
  return m && Number(m[1]) > 2 ? Number(m[1]) - 2 : undefined;
}

function decrireErreur(e, code) {
  if (e instanceof ErreurBac) return { nom: "", message: e.message, bac: true };
  if (e && typeof e === "object" && "message" in e) {
    return { nom: String(e.name || "Error"), message: String(e.message), ligne: code ? ligneDe(e.stack) : undefined };
  }
  return { nom: "", message: "Erreur levée\u202f: " + enTexte(e).slice(0, 300), bac: true };
}

self.onmessage = function (evenement) {
  var demande = evenement.data;
  var debut = 0;
  Promise.resolve()
    .then(function () {
      if (demande.genre === "expression") {
        envoyer({ genre: "debut" });
        debut = performance.now();
        return evaluerExpression(demande.modele, demande.items);
      }
      debut = performance.now();
      return executerCode(demande.code, demande.items);
    })
    .then(
      function (resultat) {
        try { envoyer({ genre: "resultat", resultat: resultat, duree: performance.now() - debut }); }
        catch (e) { envoyer({ genre: "erreur", erreur: { nom: "", message: "Le résultat ne peut pas être affiché.", bac: true } }); }
      },
      function (e) { envoyer({ genre: "erreur", erreur: decrireErreur(e, demande.genre === "code") }); }
    );
};
`;

let adresseTravailleur: string | null = null;

type Message =
  | { genre: "debut" }
  | { genre: "console"; ligne: LigneConsole }
  | { genre: "resultat"; resultat: unknown; duree: number }
  | { genre: "erreur"; erreur: ErreurExecution };

type Demande = { genre: "expression"; modele: string; items: Item[] } | { genre: "code"; code: string; items: Item[] };

function lancer<T>(demande: Demande, surConsole?: (ligne: LigneConsole) => void): Tache<T> {
  let travailleur: Worker | null = null;
  let resoudre: (issue: Issue<T> | null) => void = () => {};
  const minuteries: ReturnType<typeof setTimeout>[] = [];
  const promesse = new Promise<Issue<T> | null>((r) => (resoudre = r));

  function finir(issue: Issue<T> | null) {
    minuteries.forEach(clearTimeout);
    travailleur?.terminate();
    travailleur = null;
    resoudre(issue);
    resoudre = () => {};
  }

  const echec = (message: string, delai = false): Issue<T> => ({ ok: false, delai, erreur: { nom: "", message, bac: true } });

  try {
    adresseTravailleur ??= URL.createObjectURL(new Blob([SOURCE], { type: "text/javascript" }));
    travailleur = new Worker(adresseTravailleur);
  } catch {
    finir(echec("Le bac à sable ne peut pas démarrer dans ce navigateur."));
    return { promesse, annuler: () => {} };
  }

  const [sujet, arrete] = demande.genre === "code" ? ["Le code", "Il a été arrêté"] : ["L’expression", "Elle a été arrêtée"];
  minuteries.push(setTimeout(() => finir(echec("Le bac à sable n’a pas démarré. Rechargez la page.")), DELAI_DEMARRAGE));
  travailleur.onmessage = (e: MessageEvent<Message>) => {
    const message = e.data;
    if (message.genre === "debut") {
      minuteries.push(setTimeout(() => finir(echec(`${sujet} a mis trop de temps (boucle infinie${FINE}?). ${arrete} au bout d’une seconde.`, true)), DELAI_EXECUTION));
    } else if (message.genre === "console") {
      surConsole?.(message.ligne);
    } else if (message.genre === "resultat") {
      finir({ ok: true, resultat: message.resultat as T, duree: message.duree });
    } else {
      finir({ ok: false, delai: false, erreur: message.erreur });
    }
  };
  // Erreur hors de notre contrôle (mémoire saturée, code qui ferme le Worker…).
  travailleur.onerror = (e) => {
    e.preventDefault();
    finir(echec(`${sujet} s’est interrompu${demande.genre === "code" ? "" : "e"} brutalement${e.message ? `${FINE}: ${e.message}` : "."}`));
  };
  travailleur.postMessage(demande);
  return { promesse, annuler: () => finir(null) };
}

export function evaluerExpression(modele: string, items: Item[]) {
  return lancer<ResultatExpression>({ genre: "expression", modele, items });
}

export function executerCode(code: string, items: Item[], surConsole: (ligne: LigneConsole) => void) {
  return lancer<Item[]>({ genre: "code", code, items }, surConsole);
}
