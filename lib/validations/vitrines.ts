import { z } from "zod";
import { FINE } from "@/lib/typographie";
import { formulaireInscriptionsSchema, nomOffreSchema } from "@/lib/validations/offres";
import { slugifier } from "@/lib/validations/formation";

// Page d'une offre (/admin/offres/<id>) : vitrine (nom, adresse, accroche, présentation, dates ; la publication a son
// schéma et son action, publicationVitrineSchema de lib/validations/offres.ts, étape Publication) et
// inscriptions (Offre.venteFin, Offre.placesMax, règle dans lib/ventes.ts). Partagé entre les formulaires et les actions
// serveur. Les dates arrivent comme les saisit le navigateur (« 2026-11-14 », « 23:59 », heure de Paris) et sont
// converties côté serveur (lib/vitrines.ts, dateParis).

// Adresse de la vitrine (/offres/<slug>) : minuscules, chiffres et tirets, 3 à 60 caractères, unique.
export const SLUG_MIN = 3;
export const SLUG_MAX = 60;
const MOTIF_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// Accroche : le chapô de la vitrine sous son titre, sur deux lignes au plus à 393 px (la vitrine l'affiche ainsi depuis
// le 2026-11-13, environ 90 caractères d'Inter) ; au-delà, l'étape Vitrine est à corriger (components/admin/offres/bilan.ts).
export const ACCROCHE_MAX = 90;
export const PRESENTATION_MAX = 20_000;

// Adresse proposée depuis le nom (« Bootcamp Make (test) » → « session-de-mars-test »), vide si le nom ne donne rien.
export function slugVitrine(nom: string) {
  if (!nom.trim()) return "";
  const slug = slugifier(nom).slice(0, SLUG_MAX).replace(/-+$/g, "");
  return slug === "sans-titre" ? "" : slug;
}

// Saisie de l'adresse à la frappe : minuscules, espaces et soulignés en tirets ; le reste est jugé par le schéma.
export const normaliserSlug = (saisie: string) => saisie.toLowerCase().replace(/[\s_]+/g, "-");

const jour = z.union([z.literal(""), z.iso.date("Choisissez une date.")]);

export const vitrineSchema = z
  .object({
    // Nom public de l'offre : titre de la vitrine, nom du produit Stripe et de l'admin
    nom: nomOffreSchema,
    slug: z
      .string()
      .trim()
      .min(SLUG_MIN, `${SLUG_MIN} caractères au moins.`)
      .max(SLUG_MAX, `${SLUG_MAX} caractères au plus.`)
      .regex(MOTIF_SLUG, `Minuscules, chiffres et tirets seulement${FINE}: session-de-mars, par exemple.`),
    accroche: z.string().trim().max(ACCROCHE_MAX, `Trop long${FINE}: ${ACCROCHE_MAX} caractères au plus.`),
    presentation: z.string().trim().max(PRESENTATION_MAX, `20${FINE}000 caractères au plus.`),
    // Dates du programme annoncées, au jour près (heure de Paris) ; facultatives
    debut: jour,
    fin: jour,
  })
  .refine((v) => !v.debut || !v.fin || v.fin >= v.debut, { message: "La fin ne peut pas précéder le début.", path: ["fin"] });
export type VitrineEntree = z.infer<typeof vitrineSchema>;

const id = z.string().min(1).max(40);
export const enregistrerVitrineSchema = z.object({ offreId: id, vitrine: vitrineSchema });

// Inscriptions : date et heure de fin à Paris (sans heure, 23 h 59 ; une date passée est permise, elle ferme les
// inscriptions) et places (1 au moins, vide pour sans limite).
export const enregistrerInscriptionsSchema = z.object({ offreId: id, inscriptions: formulaireInscriptionsSchema });

// ---------- Après l'achat : message de remerciement et bouton, montrés sur la page de bienvenue et dans l'e-mail ----------

export const MERCI_MESSAGE_MAX = 5000;
export const MERCI_LIBELLE_MAX = 60;
const MERCI_URL_MAX = 500;
// Un chemin interne du LMS (« /espaces/bootcamp ») : une seule barre en tête, sans espace ni barre inverse (« //hote »
// et « /\hote » mèneraient les navigateurs vers un autre site).
const CHEMIN_INTERNE = /^\/(?![\/\\])[^\s\\]*$/;
const httpsSeul = z.url({ protocol: /^https$/ });

export const apresAchatSchema = z
  .object({
    message: z.string().trim().max(MERCI_MESSAGE_MAX, `5${FINE}000 caractères au plus.`),
    libelle: z.string().trim().max(MERCI_LIBELLE_MAX, `${MERCI_LIBELLE_MAX} caractères au plus.`),
    url: z
      .string()
      .trim()
      .max(MERCI_URL_MAX, `${MERCI_URL_MAX} caractères au plus.`)
      .refine((v) => !v || CHEMIN_INTERNE.test(v) || httpsSeul.safeParse(v).success, {
        message: `Une adresse en https://, ou un chemin du site qui commence par /${FINE}: /espaces/bootcamp, par exemple.`,
      }),
  })
  .superRefine((v, ctx) => {
    if (v.libelle && !v.url) ctx.addIssue({ code: "custom", path: ["url"], message: "Indiquez l’adresse du bouton, ou videz son libellé." });
    if (v.url && !v.libelle) ctx.addIssue({ code: "custom", path: ["libelle"], message: "Donnez un libellé au bouton, ou videz son adresse." });
  });
export type ApresAchatEntree = z.infer<typeof apresAchatSchema>;
export const enregistrerApresAchatSchema = z.object({ offreId: id, apresAchat: apresAchatSchema });
