import { z } from "zod";
import { nomsEtiquettesSchema } from "@/lib/validations/etiquettes";

// Rogner avant de valider : « a@b.fr » suivi d'une espace reste une adresse acceptée.
const email = z
  .string({ error: "Adresse e-mail manquante ou invalide" })
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: "Adresse e-mail manquante ou invalide" }));
const cleTag = z.string({ error: "Clé du groupe d’accès manquante" }).trim().min(1, "Clé du groupe d’accès manquante").max(60);

export const ouvrirAccesSchema = z.object({
  email,
  nom: z.string().trim().min(1).max(120).optional(),
  tag: cleTag,
  fin: z.iso.datetime({ offset: true }).optional(),
  // IMPORT_CIRCLE est réservé aux scripts de migration
  origine: z.enum(["ACHAT", "MANUEL"]).default("ACHAT"),
  // Session Stripe (cs_…) ou autre identifiant unique de l'achat : rend l'appel idempotent
  reference: z.string({ error: "Référence de l’achat manquante" }).trim().min(1, "Référence de l’achat manquante").max(200),
  envoyerEmail: z.boolean().default(true),
  // Facultatif : noms de tags (étiquettes de segmentation, lib/etiquettes.ts) posés sur l'élève, créés s'ils n'existent
  // pas ; leurs automatisations se déclenchent (lib/automatisations.ts). Distinct de `tag`, qui est le groupe d'accès.
  tags: nomsEtiquettesSchema.optional(),
});

export const retirerAccesSchema = z.object({
  email,
  tag: cleTag,
  reference: z.string().trim().min(1).max(200).optional(),
  motif: z.string().trim().min(1).max(200).optional(),
});

export type OuvrirAccesInput = z.infer<typeof ouvrirAccesSchema>;
export type RetirerAccesInput = z.infer<typeof retirerAccesSchema>;

// Formulaire « Donner un accès » de l'admin, partagé entre le navigateur (React Hook Form) et l'action serveur.
export function separerEmails(brut: string) {
  return [
    ...new Set(
      brut
        .split(/[\s,;]+/)
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
}

const emailSeul = z.email();
export const MAX_EMAILS = 50;
// Clé du groupe d'accès qui ouvre les lives et rediffusions du Lab (abonnement Stripe)
export const CLE_TAG_LAB = "lab";

export const donnerAccesSchema = z
  .object({
    emails: z.string().superRefine((brut, ctx) => {
      const liste = separerEmails(brut);
      if (!liste.length) return void ctx.addIssue({ code: "custom", message: "Saisissez au moins une adresse e-mail." });
      if (liste.length > MAX_EMAILS) return void ctx.addIssue({ code: "custom", message: `${MAX_EMAILS} adresses au plus à la fois.` });
      const fausse = liste.find((e) => !emailSeul.safeParse(e).success);
      if (fausse) ctx.addIssue({ code: "custom", message: `Adresse incomplète\u202f: ${fausse}. Vérifiez l’extension du domaine (.fr, .com…).` });
    }),
    // Nom d'un nouvel élève (une seule adresse) : sans lui, il est tiré de l'adresse e-mail. Un élève connu garde le sien.
    nom: z.string().trim().max(120, "120 caractères au plus.").optional(),
    tags: z.array(z.string().min(1).max(60)).min(1, "Choisissez au moins un groupe d’accès."),
    duree: z.enum(["vie", "jusqua"]),
    // AAAA-MM-JJ, seulement pour « Jusqu’au » (un champ désactivé arrive vide)
    fin: z.string().optional(),
    inviter: z.boolean(),
    // Lab seulement : l'élève paie un abonnement Stripe, qui décidera de la fin de l'accès
    abonnementLab: z.boolean(),
    // Tags (étiquettes, lib/etiquettes.ts) posés sur chaque élève une fois ses accès ouverts, automatisations comprises
    etiquettes: z.array(z.string().min(1).max(40)).max(20, "20 tags au plus."),
  })
  .superRefine((v, ctx) => {
    if (v.duree !== "jusqua") return;
    if (!v.fin || !/^\d{4}-\d{2}-\d{2}$/.test(v.fin))
      return void ctx.addIssue({ code: "custom", path: ["fin"], message: "Choisissez la date de fin de l’accès." });
    const annee = Number(v.fin.slice(0, 4));
    if (annee < 2020 || annee > 2100 || Number.isNaN(finDuJour(v.fin).getTime()))
      return void ctx.addIssue({ code: "custom", path: ["fin"], message: "Date invalide\u202f: vérifiez l’année." });
    if (finDuJour(v.fin) <= new Date()) ctx.addIssue({ code: "custom", path: ["fin"], message: "La date de fin doit être dans le futur." });
  });

export type DonnerAccesInput = z.infer<typeof donnerAccesSchema>;

// Fin d'accès choisie à la date : 23 h 59 ce jour-là à Paris, heure d'été comprise.
export function finDuJour(jour: string) {
  const midi = new Date(`${jour}T12:00:00Z`);
  const nom = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Paris", timeZoneName: "longOffset" })
    .formatToParts(midi)
    .find((p) => p.type === "timeZoneName")?.value;
  const decalage = nom?.replace("GMT", "") || "+00:00";
  return new Date(`${jour}T23:59:59${decalage}`);
}

// Fin d'un accès à durée limitée (durée d'un groupe dans une offre, DureeOffre) : `jours` jours après `depuis`, à
// 23 h 59 heure de Paris ce jour-là. Un accès de 28 jours pris un lundi matin court jusqu'au lundi soir, 4 semaines après.
export function finApresJours(depuis: Date, jours: number) {
  const jour = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(depuis.getTime() + jours * 86_400_000),
  );
  return finDuJour(jour);
}

export const accesIdSchema = z.object({ accesId: z.string().min(1).max(40) });
export const eleveIdSchema = z.object({ userId: z.string().min(1).max(60) });
