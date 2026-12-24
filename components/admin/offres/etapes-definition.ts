import { z } from "zod";

// Configuration d'une offre en étapes (page /admin/offres/<id>) : six étapes à remplir dans l'ordre, puis deux vues de
// suivi hors des étapes. Partagé entre la page (serveur : lecture de ?etape, état de chaque étape) et le shell client
// (components/admin/offres/etapes.tsx). L'étape affichée vit dans l'adresse : ?etape=<cle>.

export const ETAPES = [
  { cle: "acces", titre: "Accès" },
  { cle: "formules", titre: "Formules" },
  { cle: "inscriptions", titre: "Inscriptions" },
  { cle: "vitrine", titre: "Vitrine" },
  { cle: "apres-achat", titre: "Après l’achat" },
  { cle: "publication", titre: "Publication" },
] as const;

export const SUIVIS = [
  { cle: "contenu", titre: "Contenu" },
  { cle: "participants", titre: "Élèves" },
] as const;

export type CleEtape = (typeof ETAPES)[number]["cle"];
export type CleSuivi = (typeof SUIVIS)[number]["cle"];
export type CleVue = CleEtape | CleSuivi;

const CLES = [...ETAPES.map((e) => e.cle), ...SUIVIS.map((s) => s.cle)] as [CleVue, ...CleVue[]];

// ?etape de l'adresse : une vue connue, sinon rien (la page ouvre alors la première étape à faire).
export const vueSchema = z.enum(CLES);
export const lireVue = (brut: unknown): CleVue | null => {
  const lu = vueSchema.safeParse(Array.isArray(brut) ? brut[0] : brut);
  return lu.success ? lu.data : null;
};

export const titreVue = (vue: CleVue) => [...ETAPES, ...SUIVIS].find((v) => v.cle === vue)?.titre ?? "";

// État d'une étape, dit par une icône et un mot dans la navigation (jamais la couleur seule) :
// faite (coche), à faire (son numéro), à corriger (point d'exclamation), facultative (rien de réglé, et rien ne manque :
// son numéro dans un nœud en pointillés, jamais comptée à faire) ; lecture : offre archivée, rien à faire.
export type EtatEtape = "faite" | "a-faire" | "a-corriger" | "facultative" | "lecture";

export const LIBELLE_ETAT: Record<EtatEtape, string> = {
  faite: "Fait",
  "a-faire": "À faire",
  "a-corriger": "À corriger",
  facultative: "Facultatif",
  lecture: "Lecture seule",
};

// Ce que la navigation montre d'une étape : son état et un résumé court (« 2 en vente », « Accroche à écrire »).
export type InfoEtape = { cle: CleEtape; titre: string; etat: EtatEtape; resume: string; facultative: boolean };
// Une vue de suivi et son compte (formations ouvertes, participants)
export type InfoSuivi = { cle: CleSuivi; titre: string; compte: number };
