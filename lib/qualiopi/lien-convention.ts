import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { urlApp } from "@/lib/organisme/contexte";
import { secretOrganisme } from "@/lib/organisme/secret";

// Lien de signature d'une convention ou d'un contrat, envoyé au seul signataire. Jeton : identifiant de la demande, puis
// 32 caractères d'un HMAC du secret de l'organisme. Il reste valable après la signature, pour relire l'exemplaire signé.

const sceau = (id: string) => createHmac("sha256", secretOrganisme()).update(`convention:${id}`).digest("hex").slice(0, 32);

export const jetonConvention = (id: string) => `${id}-${sceau(id)}`;
export const cheminConvention = (id: string) => `/convention/${jetonConvention(id)}`;
export const lienConvention = (id: string) => new URL(cheminConvention(id), urlApp()).toString();

export function conventionDuJeton(jeton: string): string | null {
  const lu = /^([a-z0-9]{1,40})-([0-9a-f]{32})$/.exec(jeton);
  if (!lu) return null;
  return timingSafeEqual(Buffer.from(lu[2]), Buffer.from(sceau(lu[1]))) ? lu[1] : null;
}
