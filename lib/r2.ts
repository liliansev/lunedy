import "server-only";
import { createWriteStream } from "node:fs";
import { readFile } from "node:fs/promises";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as FluxWeb } from "node:stream/web";
import { AwsClient } from "aws4fetch";
import { env } from "@/lib/env";
import { organismeCourant } from "@/lib/organisme/contexte";

// Accès à l'espace R2 privé du LMS (API S3). Toute lecture côté navigateur passe par une URL signée à durée courte.
const config =
  env.R2_ENDPOINT && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY && env.R2_BUCKET
    ? {
        base: `${env.R2_ENDPOINT.replace(/\/$/, "")}/${env.R2_BUCKET}`,
        client: new AwsClient({
          accessKeyId: env.R2_ACCESS_KEY_ID,
          secretAccessKey: env.R2_SECRET_ACCESS_KEY,
          service: "s3",
          region: "auto",
        }),
      }
    : null;

export const r2Configure = config !== null;

function exiger() {
  if (!config) throw new Error("R2 n'est pas configuré (variables R2_* absentes).");
  return config;
}

// Clé complète d'un objet : le préfixe sépare le développement de la production dans le même espace, puis chaque
// organisme : `orgs/<slug>/` pour un organisme du registre, sauf installation existante qui garde ses clés
// (`prefixeR2`, lib/organisme/registre.ts) ; l'organisme unique garde les siennes.
const DOSSIER_ORGANISMES = "orgs/";
export const prefixeR2 = () => `${env.R2_PREFIXE ?? ""}${organismeCourant().prefixeR2}`;

export const cleR2 = (chemin: string) => `${prefixeR2()}${chemin}`;

// Garde : toute clé lue, écrite, listée ou copiée appartient à l'organisme courant. Une clé venue d'ailleurs (base d'un
// autre organisme, chemin forgé) lève avant tout appel à R2.
function verifierCle(cle: string) {
  const org = organismeCourant();
  const prefixe = prefixeR2();
  // Un préfixe à la racine (organisme unique, installation existante) n'ouvre jamais les dossiers des autres organismes
  const racine = !org.prefixeR2.startsWith(DOSSIER_ORGANISMES);
  const dehors = !cle.startsWith(prefixe) || (racine && cle.startsWith(`${prefixe}${DOSSIER_ORGANISMES}`));
  if (dehors || cle.split("/").includes("..")) throw new Error(`[r2] clé hors de l'espace de l'organisme ${org.slug} : ${cle}`);
  return cle;
}

const urlObjet = (cle: string) => `${exiger().base}/${verifierCle(cle).split("/").map(encodeURIComponent).join("/")}`;

export async function urlSignee(cle: string, dureeSecondes = 7200) {
  const url = new URL(urlObjet(cle));
  url.searchParams.set("X-Amz-Expires", String(dureeSecondes));
  const requete = await exiger().client.sign(url.toString(), { method: "GET", aws: { signQuery: true } });
  return requete.url;
}

export async function lireTexte(cle: string) {
  const reponse = await exiger().client.fetch(urlObjet(cle));
  if (reponse.status === 404) return null;
  if (!reponse.ok) throw new Error(`Lecture R2 impossible (${reponse.status}) : ${cle}`);
  return reponse.text();
}

// Envoi d'un fichier (dépôt d'atelier, capture d'un commentaire) depuis le serveur : le navigateur n'écrit jamais
// directement dans l'espace. Le fichier est toujours servi en téléchargement (jamais affiché par le navigateur), avec un
// type déduit côté serveur. Longueur posée à la main, comme pour envoyerPartie : pendant une requête, le fetch de Next
// envoie le corps en flux, sans Content-Length, et R2 répond 411 au-delà de quelques dizaines de Ko.
export async function deposerObjet(cle: string, corps: ArrayBuffer | Uint8Array<ArrayBuffer>, type: string) {
  const octets = new Uint8Array(corps);
  const reponse = await exiger().client.fetch(urlObjet(cle), {
    method: "PUT",
    body: octets,
    headers: { "content-type": type, "content-disposition": "attachment", "content-length": String(octets.byteLength) },
  });
  if (!reponse.ok) throw new Error(`Envoi R2 impossible (${reponse.status}) : ${cle}`);
}

export async function supprimerObjet(cle: string) {
  const reponse = await exiger().client.fetch(urlObjet(cle), { method: "DELETE" });
  if (!reponse.ok && reponse.status !== 404) throw new Error(`Suppression R2 impossible (${reponse.status}) : ${cle}`);
}

// Lien de téléchargement signé qui propose le nom d'origine du fichier.
export async function urlTelechargement(cle: string, nom: string, dureeSecondes = 600) {
  const url = new URL(urlObjet(cle));
  url.searchParams.set("X-Amz-Expires", String(dureeSecondes));
  url.searchParams.set("response-content-disposition", `attachment; filename*=UTF-8''${encodeURIComponent(nom)}`);
  url.searchParams.set("response-content-type", "application/octet-stream");
  const requete = await exiger().client.sign(url.toString(), { method: "GET", aws: { signQuery: true } });
  return requete.url;
}

// ---------- Envoi en plusieurs morceaux (vidéos envoyées depuis le navigateur, via le serveur) ----------

const echapperXml = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export async function demarrerEnvoiMultiple(cle: string, type: string) {
  const reponse = await exiger().client.fetch(`${urlObjet(cle)}?uploads`, { method: "POST", headers: { "content-type": type } });
  if (!reponse.ok) throw new Error(`Envoi multiple R2 refusé (${reponse.status}) : ${cle}`);
  const uploadId = (await reponse.text()).match(/<UploadId>([^<]+)<\/UploadId>/)?.[1];
  if (!uploadId) throw new Error(`Envoi multiple R2 sans identifiant : ${cle}`);
  return uploadId;
}

// Un morceau (5 Mo au moins, sauf le dernier) ; renvoie son ETag, à rendre à la fin de l'envoi.
// Le corps est recopié dans un Uint8Array : l'ArrayBuffer venu de la requête de Next partait sans longueur (R2 répond 411).
export async function envoyerPartie(cle: string, uploadId: string, numero: number, corps: Uint8Array<ArrayBuffer>) {
  const url = `${urlObjet(cle)}?partNumber=${numero}&uploadId=${encodeURIComponent(uploadId)}`;
  const reponse = await exiger().client.fetch(url, {
    method: "PUT",
    body: corps,
    headers: { "content-length": String(corps.byteLength) },
    signal: AbortSignal.timeout(120_000),
  });
  const etag = reponse.headers.get("etag");
  if (!reponse.ok || !etag) throw new Error(`Morceau ${numero} refusé par R2 (${reponse.status}) : ${cle}`);
  return etag;
}

export async function terminerEnvoiMultiple(cle: string, uploadId: string, parties: { numero: number; etag: string }[]) {
  const corps = `<CompleteMultipartUpload>${[...parties]
    .sort((a, b) => a.numero - b.numero)
    .map((p) => `<Part><PartNumber>${p.numero}</PartNumber><ETag>${echapperXml(p.etag)}</ETag></Part>`)
    .join("")}</CompleteMultipartUpload>`;
  const reponse = await exiger().client.fetch(`${urlObjet(cle)}?uploadId=${encodeURIComponent(uploadId)}`, {
    method: "POST",
    body: corps,
    headers: { "content-type": "application/xml" },
  });
  // R2 peut répondre 200 avec une erreur dans le corps : on vérifie les deux.
  const texte = await reponse.text();
  if (!reponse.ok || texte.includes("<Error>")) throw new Error(`Fin de l'envoi multiple refusée (${reponse.status}) : ${cle}`);
}

export async function annulerEnvoiMultiple(cle: string, uploadId: string) {
  const reponse = await exiger().client.fetch(`${urlObjet(cle)}?uploadId=${encodeURIComponent(uploadId)}`, { method: "DELETE" });
  if (!reponse.ok && reponse.status !== 404) throw new Error(`Annulation de l'envoi multiple impossible (${reponse.status}) : ${cle}`);
}

// Objet R2 → fichier local (source d'une vidéo à préparer), en flux : jamais tout en mémoire.
export async function telechargerVersFichier(cle: string, chemin: string) {
  const reponse = await exiger().client.fetch(urlObjet(cle));
  if (!reponse.ok || !reponse.body) throw new Error(`Lecture R2 impossible (${reponse.status}) : ${cle}`);
  await pipeline(Readable.fromWeb(reponse.body as FluxWeb), createWriteStream(chemin));
}

// Fichier local → objet R2 (segments et listes de lecture HLS, quelques Mo chacun). Cinq essais, erreurs réseau
// comprises : une vidéo d'une heure fait près de 2 000 envois, un seul raté ne doit pas perdre l'encodage.
export async function deposerFichier(cle: string, chemin: string, type: string) {
  const corps = new Uint8Array(await readFile(chemin));
  for (let essai = 1; ; essai++) {
    try {
      const reponse = await exiger().client.fetch(urlObjet(cle), {
        method: "PUT",
        body: corps,
        // Longueur posée à la main (voir deposerObjet) : appelée pendant une requête, l'envoi partirait sans elle.
        headers: { "content-type": type, "content-length": String(corps.byteLength) },
        signal: AbortSignal.timeout(120_000),
      });
      if (reponse.ok) return;
      if (reponse.status < 500) throw new Error(`Envoi R2 refusé (${reponse.status}) : ${cle}`);
      if (essai >= 5) throw new Error(`R2 indisponible (${reponse.status}) : ${cle}`);
    } catch (erreur) {
      if (essai >= 5 || (erreur instanceof Error && erreur.message.startsWith("Envoi R2 refusé"))) throw erreur;
    }
    await new Promise((r) => setTimeout(r, Math.min(30_000, essai * 3000)));
  }
}

// Taille d'un objet (contrôle d'une source assemblée), null s'il n'existe pas.
export async function tailleObjet(cle: string) {
  const reponse = await exiger().client.fetch(urlObjet(cle), { method: "HEAD", signal: AbortSignal.timeout(30_000) });
  if (reponse.status === 404) return null;
  if (!reponse.ok) throw new Error(`Lecture R2 impossible (${reponse.status}) : ${cle}`);
  return Number(reponse.headers.get("content-length") ?? 0);
}

// Efface tous les objets sous un préfixe (version HLS partielle ou remplacée), par pages de 1 000.
export async function supprimerPrefixe(prefixe: string) {
  verifierCle(prefixe);
  for (let essais = 0; essais < 100; essais++) {
    const url = `${exiger().base}?list-type=2&max-keys=1000&prefix=${encodeURIComponent(prefixe)}`;
    const reponse = await exiger().client.fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (!reponse.ok) throw new Error(`Liste R2 impossible (${reponse.status}) : ${prefixe}`);
    const cles = [...(await reponse.text()).matchAll(/<Key>([^<]+)<\/Key>/g)].map((m) => m[1].replace(/&amp;/g, "&"));
    if (!cles.length) return;
    for (let i = 0; i < cles.length; i += 8) await Promise.all(cles.slice(i, i + 8).map((cle) => supprimerObjet(cle)));
  }
}

// Clés de tous les objets sous un préfixe, par pages de 1 000.
export async function listerPrefixe(prefixe: string): Promise<string[]> {
  verifierCle(prefixe);
  const cles: string[] = [];
  let suite: string | null = null;
  for (let pages = 0; pages < 100; pages++) {
    const url = `${exiger().base}?list-type=2&max-keys=1000&prefix=${encodeURIComponent(prefixe)}${suite ? `&continuation-token=${encodeURIComponent(suite)}` : ""}`;
    const reponse = await exiger().client.fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (!reponse.ok) throw new Error(`Liste R2 impossible (${reponse.status}) : ${prefixe}`);
    const xml = await reponse.text();
    cles.push(...[...xml.matchAll(/<Key>([^<]+)<\/Key>/g)].map((m) => m[1].replace(/&amp;/g, "&")));
    suite = /<IsTruncated>true<\/IsTruncated>/.test(xml) ? (xml.match(/<NextContinuationToken>([^<]+)<\/NextContinuationToken>/)?.[1] ?? null) : null;
    if (!suite) break;
  }
  return cles;
}

// Copie un objet dans l'espace, côté R2 (CopyObject de l'API S3) : rien ne transite par le serveur.
export async function copierObjet(source: string, destination: string) {
  const reponse = await exiger().client.fetch(urlObjet(destination), {
    method: "PUT",
    headers: { "x-amz-copy-source": `/${env.R2_BUCKET}/${verifierCle(source).split("/").map(encodeURIComponent).join("/")}` },
    signal: AbortSignal.timeout(60_000),
  });
  if (!reponse.ok) throw new Error(`Copie R2 impossible (${reponse.status}) : ${source} → ${destination}`);
}
