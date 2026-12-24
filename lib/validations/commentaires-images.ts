import { z } from "zod";
import { ascii, commencePar, MAX_IMAGES_PAR_MESSAGE, type TypeImage } from "@/lib/lecon-bornes";
import { publierCommentaireSchema } from "@/lib/validations/commentaires";

export { FORMATS_IMAGE, MAX_IMAGES_PAR_MESSAGE, TAILLE_MAX_IMAGE, TYPES_IMAGE, typeDeLImage, type TypeImage } from "@/lib/lecon-bornes";

// Captures d'écran jointes aux questions et aux réponses (scénario Make ou n8n). Partagé entre le navigateur (refus
// immédiat d'un fichier qui n'est pas une image) et le serveur, qui refait toutes les vérifications.
export const IMAGES_PAR_JOUR = 20;
// Une capture envoyée puis jamais publiée ne se rattache plus après 24 h ; elle est effacée au prochain envoi de l'élève
// ou au tour d'une heure de instrumentation.ts.
export const VIE_IMAGE_NON_PUBLIEE_MS = 24 * 60 * 60_000;
// Au-delà, le navigateur de chaque lecteur peinerait à la décoder (une capture de scénario défilée reste bien en deçà).
const COTE_MAX = 20_000;
const PIXELS_MAX = 50_000_000;

const u16be = (o: Uint8Array, i: number) => (o[i] << 8) | o[i + 1];
const u16le = (o: Uint8Array, i: number) => o[i] | (o[i + 1] << 8);
const u24le = (o: Uint8Array, i: number) => o[i] | (o[i + 1] << 8) | (o[i + 2] << 16);
const u32be = (o: Uint8Array, i: number) => ((o[i] << 24) >>> 0) + ((o[i + 1] << 16) | (o[i + 2] << 8) | o[i + 3]);

function dimensionsJpeg(o: Uint8Array) {
  let i = 2;
  while (i + 9 < o.length) {
    if (o[i] !== 0xff) return null;
    const marqueur = o[i + 1];
    // Octets de remplissage entre deux segments
    if (marqueur === 0xff) {
      i += 1;
      continue;
    }
    // SOF0 à SOF15, sauf DHT (C4), JPG (C8) et DAC (CC) : hauteur puis largeur
    if (marqueur >= 0xc0 && marqueur <= 0xcf && marqueur !== 0xc4 && marqueur !== 0xc8 && marqueur !== 0xcc) {
      return { hauteur: u16be(o, i + 5), largeur: u16be(o, i + 7) };
    }
    i += 2 + u16be(o, i + 2);
  }
  return null;
}

function dimensionsWebp(o: Uint8Array) {
  if (o.length < 30) return null;
  if (commencePar(o, ascii("VP8 "), 12)) return { largeur: u16le(o, 26) & 0x3fff, hauteur: u16le(o, 28) & 0x3fff };
  if (commencePar(o, ascii("VP8L"), 12)) {
    const [b0, b1, b2, b3] = [o[21], o[22], o[23], o[24]];
    return { largeur: 1 + (((b1 & 0x3f) << 8) | b0), hauteur: 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6)) };
  }
  if (commencePar(o, ascii("VP8X"), 12)) return { largeur: 1 + u24le(o, 24), hauteur: 1 + u24le(o, 27) };
  return null;
}

// Largeur et hauteur lues dans l'en-tête, sans décoder l'image. Null si l'en-tête est illisible (fichier abîmé ou
// déguisé : seuls les premiers octets ressemblent à une image).
export function dimensionsDeLImage(octets: Uint8Array, type: TypeImage): { largeur: number; hauteur: number } | null {
  const d =
    type === "image/png"
      ? octets.length >= 24 && commencePar(octets, ascii("IHDR"), 12)
        ? { largeur: u32be(octets, 16), hauteur: u32be(octets, 20) }
        : null
      : type === "image/gif"
        ? octets.length >= 10
          ? { largeur: u16le(octets, 6), hauteur: u16le(octets, 8) }
          : null
        : type === "image/webp"
          ? dimensionsWebp(octets)
          : dimensionsJpeg(octets);
  return d && d.largeur > 0 && d.hauteur > 0 ? d : null;
}

export const imageTropGrande = (d: { largeur: number; hauteur: number }) => d.largeur > COTE_MAX || d.hauteur > COTE_MAX || d.largeur * d.hauteur > PIXELS_MAX;

const id = z.string().min(1).max(40);

// Envoi d'une capture (formulaire multipart de /api/commentaires/images) : la leçon sous laquelle l'élève écrit.
export const envoiImageSchema = z.object({ leconId: id });

// Publication d'une question ou d'une réponse, avec ses captures déjà envoyées (leurs identifiants).
export const publierAvecImagesSchema = publierCommentaireSchema.extend({
  images: z
    .array(id)
    .max(MAX_IMAGES_PAR_MESSAGE, `${MAX_IMAGES_PAR_MESSAGE} captures au plus par message.`)
    .refine((ids) => new Set(ids).size === ids.length, "Une même capture est jointe deux fois.")
    .default([]),
});
export type PublierAvecImagesInput = z.input<typeof publierAvecImagesSchema>;

export const imageCommentaireSchema = z.object({ id });
