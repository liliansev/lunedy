import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

// Secrets du registre des organismes (URL de chaque base, clés de services) chiffrés au repos en AES-256-GCM avec
// REGISTRE_CLE_CHIFFREMENT (32 octets en base64). Format stocké : « v1.<iv>.<étiquette>.<texte chiffré> », en base64url.

function cle() {
  const brute = process.env.REGISTRE_CLE_CHIFFREMENT?.trim();
  if (!brute) throw new Error("[registre] REGISTRE_CLE_CHIFFREMENT absente");
  const octets = Buffer.from(brute, "base64");
  if (octets.length !== 32) throw new Error("[registre] REGISTRE_CLE_CHIFFREMENT doit faire 32 octets (base64)");
  return octets;
}

export function chiffrer(texte: string) {
  const iv = randomBytes(12);
  const chiffreur = createCipheriv("aes-256-gcm", cle(), iv);
  const chiffre = Buffer.concat([chiffreur.update(texte, "utf8"), chiffreur.final()]);
  return ["v1", iv.toString("base64url"), chiffreur.getAuthTag().toString("base64url"), chiffre.toString("base64url")].join(".");
}

export function dechiffrer(valeur: string) {
  const [version, iv, etiquette, chiffre] = valeur.split(".");
  if (version !== "v1" || !iv || !etiquette || !chiffre) throw new Error("[registre] valeur chiffrée illisible");
  const dechiffreur = createDecipheriv("aes-256-gcm", cle(), Buffer.from(iv, "base64url"));
  dechiffreur.setAuthTag(Buffer.from(etiquette, "base64url"));
  return Buffer.concat([dechiffreur.update(Buffer.from(chiffre, "base64url")), dechiffreur.final()]).toString("utf8");
}

// Empreinte d'une clé d'API (comparée sans la stocker en clair)
export const empreinte = (valeur: string) => createHash("sha256").update(valeur).digest("hex");
