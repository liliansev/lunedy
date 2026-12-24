import { z } from "zod";
import { FINE } from "@/lib/typographie";

// Bootcamp d'un tag (page /admin/groupes/<id>) : réglages (Tag.suiviPresence, Tag.themesLives, Tag.sujetProjet, consigne
// et date limite du sujet), présence aux lives, décision sur un sujet de projet, thèmes proposés. Partagé entre les
// formulaires et les actions serveur. Les dates arrivent comme les saisit le navigateur (« 2026-11-14 », « 18:00 »,
// heure de Paris) et sont converties côté serveur (lib/bootcamp-admin.ts, dateParis).

// Limites communes avec l'espace du participant (dépôt du sujet, proposition d'un thème) : mêmes nombres des deux côtés.
export const SUJET_MIN = 10;
export const SUJET_MAX = 2000;
export const THEME_MIN = 3;
export const THEME_MAX = 300;
export const COMMENTAIRE_SUJET_MAX = 2000;
// Consigne du sujet de projet, en Markdown
export const CONSIGNE_SUJET_MAX = 5000;
// Sans heure, la date limite tombe à la dernière minute du jour (même règle que la fin des inscriptions).
export const HEURE_LIMITE_PAR_DEFAUT = "23:59";

const id = z.string().min(1).max(64);
const jour = z.union([z.literal(""), z.iso.date("Choisissez une date.")]);
const heure = z.union([z.literal(""), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Heure invalide.")]);

export const reglagesBootcampSchema = z
  .object({
    suiviPresence: z.boolean(),
    themesLives: z.boolean(),
    sujetProjet: z.boolean(),
    consigneSujet: z.string().trim().max(CONSIGNE_SUJET_MAX, `5${FINE}000 caractères au plus.`),
    sujetAvantJour: jour,
    sujetAvantHeure: heure,
  })
  .refine((v) => !v.sujetAvantHeure || v.sujetAvantJour, { message: "Choisissez aussi le jour.", path: ["sujetAvantJour"] });
export type ReglagesBootcampEntree = z.infer<typeof reglagesBootcampSchema>;

export const enregistrerReglagesBootcampSchema = z.object({ tagId: id, reglages: reglagesBootcampSchema });

// Case de la grille de présence : cochée (présent, notée à la main) ou décochée (la ligne disparaît). `retablir` ne sert
// qu'à « Annuler » après un décochage : la présence revient avec son origine et sa date (un clic sur « Rejoindre » reste
// un clic, à son heure, dans le relevé d'assiduité).
export const presenceSchema = z.object({
  tagId: id,
  evenementId: id,
  userId: id,
  present: z.boolean(),
  retablir: z.object({ source: z.enum(["ADMIN", "REJOINDRE"]), notee: z.iso.datetime() }).optional(),
});
export type PresenceEntree = z.infer<typeof presenceSchema>;

export const DECISIONS_SUJET = ["VALIDE", "A_REVOIR"] as const;
export type DecisionSujet = (typeof DECISIONS_SUJET)[number];

// Formulaire de la fenêtre de décision : commentaire facultatif pour valider, obligatoire pour demander de revoir.
export const decisionSujetSchema = z
  .object({
    decision: z.enum(DECISIONS_SUJET),
    commentaire: z.string().trim().max(COMMENTAIRE_SUJET_MAX, `2${FINE}000 caractères au plus.`),
  })
  .refine((v) => v.decision !== "A_REVOIR" || v.commentaire.length > 0, {
    message: "Dites au participant ce qu’il doit revoir.",
    path: ["commentaire"],
  });
export type DecisionSujetEntree = z.infer<typeof decisionSujetSchema>;

// `version` : date de dernière modification du sujet lue à l'affichage. Le participant l'a changé depuis (ou une autre
// décision est passée) : la décision est refusée, l'admin relit d'abord.
export const deciderSujetSchema = z.object({ sujetId: id, version: z.iso.datetime(), decision: decisionSujetSchema });

export const themeTraiteSchema = z.object({ themeId: id, traite: z.boolean() });
