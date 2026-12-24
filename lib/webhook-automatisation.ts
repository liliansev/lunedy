import "server-only";
import { createHmac, randomBytes } from "node:crypto";
import { lookup as resoudre, type LookupAddress } from "node:dns";
import https from "node:https";
import type { LookupFunction } from "node:net";
import { adresseIpRefusee } from "@/lib/validations/adresse-ip";
import { FINE } from "@/lib/typographie";
import { urlWebhookSchema } from "@/lib/validations/automatisations";
import { marque } from "@/lib/marque";

// Action « appeler une URL » des automatisations (webhook vers n8n ou Make) : POST JSON signé, https seulement, 5 s au
// plus, sans suivre de redirection. Protection SSRF : l'adresse est vérifiée au moment même de la connexion (la
// résolution DNS passe par `lookupSur`, qui refuse toute adresse privée, de bouclage ou de lien local) ; un nom qui
// résoudrait autrement entre la vérification et l'appel (DNS rebinding) n'y échappe donc pas. Signature : en-tête
// `X-Formation-Signature: t=<secondes>,v1=<hex>`, HMAC-SHA256 de « <t>.<corps> » avec le secret de l'automatisation
// (comme Stripe) ; `X-Formation-Evenement` porte l'identifiant de l'événement, le même à chaque nouvel essai, pour que
// le destinataire écarte un doublon.

export const DELAI_WEBHOOK_MS = 5_000;
const CORPS_REPONSE_MAX = 64 * 1024;

// Développement et tests seulement (jamais en production) : autorise le bouclage (127.0.0.0/8, ::1) et un certificat
// auto-signé, pour un serveur de test local. Les réseaux privés restent refusés.
const bouclagePermis = () => process.env.NODE_ENV !== "production" && process.env.AUTOMATISATIONS_WEBHOOK_BOUCLAGE === "1";
const bouclage = (ip: string) => /^127\./.test(ip) || ip === "::1" || ip === "::ffff:127.0.0.1";

export class ErreurWebhook extends Error {}

export const nouveauSecretWebhook = () => `whsec_${randomBytes(24).toString("base64url")}`;

export function signatureWebhook(secret: string, corps: string, horodatage = Math.floor(Date.now() / 1000)) {
  const v1 = createHmac("sha256", secret).update(`${horodatage}.${corps}`).digest("hex");
  return `t=${horodatage},v1=${v1}`;
}

type Resolveur = (hote: string, cb: (erreur: NodeJS.ErrnoException | null, adresses: LookupAddress[]) => void) => void;
const resolveurSysteme: Resolveur = (hote, cb) => resoudre(hote, { all: true, verbatim: true }, cb);

// Résolution vérifiée : toutes les adresses du nom doivent être publiques (une seule privée suffit à refuser).
function lookupSur(resolveur: Resolveur): LookupFunction {
  return (hote, options, rappel) => {
    resolveur(hote, (erreur, adresses) => {
      if (erreur) return rappel(erreur, "", 0);
      const refusee = adresses.find((a) => adresseIpRefusee(a.address) && !(bouclagePermis() && bouclage(a.address)));
      if (refusee || !adresses.length) {
        const e = Object.assign(new ErreurWebhook(`Adresse refusée : ${hote} mène à ${refusee?.address ?? "aucune adresse"}, une adresse locale ou privée.`), {
          code: "EADDRREFUSEE",
        });
        return rappel(e, "", 0);
      }
      const famille = typeof options === "object" && options?.family ? Number(options.family) : 0;
      const retenues = famille ? adresses.filter((a) => a.family === famille) : adresses;
      if (typeof options === "object" && options?.all) return (rappel as unknown as (e: null, a: LookupAddress[]) => void)(null, retenues);
      const premiere = retenues[0] ?? adresses[0]!;
      rappel(null, premiere.address, premiere.family);
    });
  };
}

// `definitive` : un nouvel essai ne changera rien (adresse refusée, redirection 3xx jamais suivie, réponse 4xx hors 408,
// 425 et 429) ; sinon (pas de réponse, 429, 5xx), l'échec est temporaire et la file réessaie.
export type ReponseWebhook = { ok: boolean; definitive: boolean; code: number | null; dureeMs: number; erreur: string | null };
export const definitiveSelonCode = (code: number) => code >= 300 && code < 500 && ![408, 425, 429].includes(code);
// Message d'une réponse autre que 2xx : une redirection n'est pas suivie (adresse finale à indiquer)
export const messageReponse = (code: number) =>
  code >= 300 && code < 400 ? `L’URL a répondu ${code} (redirection non suivie)${FINE}: indiquez l’adresse finale.` : `L’URL a répondu ${code}.`;

// Appelle l'URL (POST du corps JSON, signé). Ne lève pas : rend le code (null sans réponse), la durée et l'erreur.
// `resolveur` : pour les tests (simuler un nom qui résout vers une adresse privée).
export async function appelerUrl(
  url: string,
  corps: unknown,
  secret: string,
  { evenementId, resolveur = resolveurSysteme }: { evenementId: string; resolveur?: Resolveur },
) {
  const debut = Date.now();
  const fin = (r: Omit<ReponseWebhook, "dureeMs">): ReponseWebhook => ({ ...r, dureeMs: Date.now() - debut });
  // Adresse relue à chaque appel (https, sans identifiants, pas d'adresse privée écrite en chiffres ni de nom local)
  const valide = urlWebhookSchema.safeParse(url);
  if (!valide.success) return fin({ ok: false, definitive: true, code: null, erreur: valide.error.issues[0]?.message ?? "Adresse refusée." });
  const adresse = new URL(url);
  const charge = JSON.stringify(corps);
  return new Promise<ReponseWebhook>((resolu) => {
    let termine = false;
    const finir = (r: Omit<ReponseWebhook, "dureeMs">) => {
      if (termine) return;
      termine = true;
      resolu(fin(r));
    };
    const requete = https.request(
      {
        protocol: "https:",
        hostname: adresse.hostname.replace(/^\[|\]$/g, ""),
        port: adresse.port || 443,
        path: `${adresse.pathname}${adresse.search}`,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(charge),
          "User-Agent": `Lunedy-Automatisations/1.0`,
          [`${marque.prefixeEntetes}-Evenement`]: evenementId,
          [`${marque.prefixeEntetes}-Signature`]: signatureWebhook(secret, charge),
        },
        lookup: lookupSur(resolveur),
        timeout: DELAI_WEBHOOK_MS,
        rejectUnauthorized: !bouclagePermis(),
        agent: false,
      },
      (reponse) => {
        let recus = 0;
        reponse.on("data", (morceau: Buffer) => {
          recus += morceau.length;
          if (recus > CORPS_REPONSE_MAX) reponse.destroy();
        });
        const code = reponse.statusCode ?? null;
        const ok = code !== null && code >= 200 && code < 300;
        const issue = {
          ok,
          definitive: !ok && code !== null && definitiveSelonCode(code),
          code,
          erreur: ok || code === null ? (ok ? null : "Réponse illisible.") : messageReponse(code),
        };
        reponse.on("end", () => finir(issue));
        reponse.on("close", () => finir(issue));
        reponse.on("error", () => finir(issue));
      },
    );
    // Délai total (connexion comprise) : au-delà de 5 s, l'appel est abandonné.
    const minuteur = setTimeout(() => {
      requete.destroy(new ErreurWebhook(`Pas de réponse en ${DELAI_WEBHOOK_MS / 1000} s.`));
    }, DELAI_WEBHOOK_MS);
    requete.on("timeout", () => requete.destroy(new ErreurWebhook(`Pas de réponse en ${DELAI_WEBHOOK_MS / 1000} s.`)));
    requete.on("error", (erreur) => {
      const message = erreur instanceof ErreurWebhook ? erreur.message : `Appel impossible : ${(erreur as NodeJS.ErrnoException).code ?? erreur.message}.`;
      // Adresse refusée à la connexion (résolution vers une adresse privée) : définitif ; panne, délai dépassé : temporaire
      finir({ ok: false, definitive: (erreur as NodeJS.ErrnoException).code === "EADDRREFUSEE", code: null, erreur: message });
    });
    requete.on("close", () => clearTimeout(minuteur));
    requete.end(charge);
  });
}
