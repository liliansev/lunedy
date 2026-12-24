import "server-only";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import type { Outil } from "@/lib/facturation/outils";
import { secretOrganisme } from "@/lib/organisme/secret";

// Clé d'API de l'outil relié, chiffrée au repos en AES-256-GCM par une clé dérivée du secret de l'organisme : une copie
// de la base seule ne la donne pas. Changer BETTER_AUTH_SECRET la rend illisible, l'organisme relie alors son compte à
// nouveau. L'outil est lié au chiffré : une clé ne se relit pas pour un autre.

const cleCoffre = () => Buffer.from(hkdfSync("sha256", secretOrganisme(), "", "lunedy:facturation:v1", 32));

export function sceller(cle: string, outil: Outil) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", cleCoffre(), iv).setAAD(Buffer.from(outil));
  const chiffre = Buffer.concat([c.update(cle, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), chiffre.toString("base64url")].join(".");
}

export function ouvrir(valeur: string, outil: Outil): string | null {
  const [version, iv, etiquette, chiffre] = valeur.split(".");
  if (version !== "v1" || !iv || !etiquette || !chiffre) return null;
  try {
    const d = createDecipheriv("aes-256-gcm", cleCoffre(), Buffer.from(iv, "base64url"), { authTagLength: 16 }).setAAD(Buffer.from(outil));
    d.setAuthTag(Buffer.from(etiquette, "base64url"));
    return Buffer.concat([d.update(Buffer.from(chiffre, "base64url")), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}
