import { prisma } from "@/lib/db";
import { EXTENSIONS_FICHIER_LECON, lienFichierLecon, nomFichierLecon, TAILLE_MAX_FICHIER_LECON, TYPES_FICHIER_LECON } from "@/lib/fichiers-lecon";
import { origineAutorisee } from "@/lib/organisme/contexte";
import { cleR2, deposerObjet, r2Configure, tailleObjet } from "@/lib/r2";
import { utilisateurReel } from "@/lib/session";

const erreur = (message: string, status = 400) => Response.json({ ok: false, erreur: message }, { status });
const TROP_LOURD = "Fichier trop lourd : 20 Mo au plus.";
// Le fichier plus l'enveloppe du formulaire
const CORPS_MAX = TAILLE_MAX_FICHIER_LECON + 64 * 1024;

// Corps lu morceau par morceau et coupé dès qu'il dépasse la limite (même lecture que le dépôt d'un livrable).
async function lireCorps(requete: Request) {
  const lecteur = requete.body?.getReader();
  if (!lecteur) return null;
  const morceaux: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) break;
    total += value.byteLength;
    if (total > CORPS_MAX) {
      await lecteur.cancel();
      return "trop-lourd" as const;
    }
    morceaux.push(value);
  }
  return new Blob(morceaux as BlobPart[]);
}

// « Joindre un fichier » de l'éditeur d'une leçon (lib/fichiers-lecon.ts) : le fichier part sur R2 sous
// lecons/<leçon>/<nom>, servi aux élèves par /api/lecons/<leçon>/fichiers/<nom>. Le lien, lui, s'ajoute au texte dans
// l'éditeur et s'enregistre avec lui. Une route plutôt qu'une action serveur : les actions plafonnent le corps à 1 Mo.
export async function POST(requete: Request, { params }: RouteContext<"/api/admin/lecons/[leconId]/fichiers">) {
  if (!origineAutorisee(requete.headers.get("origin"))) return erreur("Origine refusée.", 403);
  // L'admin réel, même pendant un aperçu de l'espace élève (comme toute l'administration).
  const utilisateur = await utilisateurReel();
  if (utilisateur?.role !== "ADMIN") return erreur("Introuvable.", 404);
  const { leconId } = await params;
  const lecon = await prisma.lecon.findUnique({ where: { id: leconId }, select: { id: true } });
  if (!lecon) return erreur("Cette leçon n’existe plus.", 404);

  if (Number(requete.headers.get("content-length") ?? "") > CORPS_MAX) return erreur(TROP_LOURD, 413);
  const corps = await lireCorps(requete);
  if (corps === "trop-lourd") return erreur(TROP_LOURD, 413);
  let formulaire: FormData;
  try {
    formulaire = await new Response(corps, { headers: { "content-type": requete.headers.get("content-type") ?? "" } }).formData();
  } catch {
    return erreur("Envoi illisible. Réessayez.");
  }
  const fichier = formulaire.get("fichier");
  if (!(fichier instanceof File) || fichier.size === 0) return erreur("Choisissez un fichier.");
  if (fichier.size > TAILLE_MAX_FICHIER_LECON) return erreur(TROP_LOURD, 413);
  const nomme = nomFichierLecon(fichier.name);
  if (!nomme) return erreur(`Format non accepté. Formats possibles : ${EXTENSIONS_FICHIER_LECON.join(", ")}.`);
  if (!r2Configure) return erreur("Le stockage des fichiers n’est pas configuré.", 503);

  const cle = cleR2(`lecons/${leconId}/${nomme.nom}`);
  try {
    // Même nom : le fichier remplace l'ancien, sous le même lien (les élèves téléchargent aussitôt la nouvelle version).
    const remplace = (await tailleObjet(cle)) !== null;
    await deposerObjet(cle, await fichier.arrayBuffer(), TYPES_FICHIER_LECON[nomme.extension]!);
    return Response.json({ ok: true, nom: nomme.nom, href: lienFichierLecon(leconId, nomme.nom), remplace });
  } catch (e) {
    console.error("[lecons] fichier joint non enregistré sur R2", e);
    return erreur("Le fichier n’a pas pu être enregistré. Réessayez dans un instant.", 502);
  }
}
