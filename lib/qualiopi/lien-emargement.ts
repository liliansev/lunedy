import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { encode } from "uqr";
import { urlApp } from "@/lib/organisme/contexte";
import { secretOrganisme } from "@/lib/organisme/secret";

// Lien d'émargement d'un créneau, montré en QR code par le formateur ou l'administration : le stagiaire signe sans se
// connecter, avec l'adresse e-mail de son inscription. Jeton : identifiant du créneau, puis 32 caractères d'un HMAC du
// secret de l'organisme (rien à garder en base, rien à deviner). Il ne vaut que dans la fenêtre de signature.

const TAILLE = 32;
const sceau = (creneauId: string) => createHmac("sha256", secretOrganisme()).update(`emargement:${creneauId}`).digest("hex").slice(0, TAILLE);

export const jetonCreneau = (creneauId: string) => `${creneauId}-${sceau(creneauId)}`;

// Créneau d'un jeton, ou null s'il n'est pas de nous
export function creneauDuJeton(jeton: string): string | null {
  const lu = /^([a-z0-9]{1,40})-([0-9a-f]{32})$/.exec(jeton);
  if (!lu) return null;
  return timingSafeEqual(Buffer.from(lu[2]), Buffer.from(sceau(lu[1]))) ? lu[1] : null;
}

// QR code en un seul chemin SVG, dans un carré de `taille` modules (marge comprise)
export type LienCreneau = { url: string; qr: { taille: number; chemin: string } };

export function lienCreneau(creneauId: string): LienCreneau {
  const url = `${urlApp()}/emargement/${jetonCreneau(creneauId)}`;
  const { data, size } = encode(url, { ecc: "M", border: 4 });
  const chemin = data.flatMap((ligne, y) => ligne.map((noir, x) => (noir ? `M${x} ${y}h1v1h-1z` : ""))).join("");
  return { url, qr: { taille: size, chemin } };
}
