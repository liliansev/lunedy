import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { apercuActif, REFUS_APERCU } from "@/lib/apercu";
import { menageImages, urlImage } from "@/lib/commentaires";
import { prisma } from "@/lib/db";
import { peutSuivreLecon } from "@/lib/formation";
import { cleR2, deposerObjet, r2Configure, supprimerObjet } from "@/lib/r2";
import { utilisateurCourant } from "@/lib/session";
import {
  dimensionsDeLImage,
  envoiImageSchema,
  FORMATS_IMAGE,
  IMAGES_PAR_JOUR,
  imageTropGrande,
  TAILLE_MAX_IMAGE,
  typeDeLImage,
} from "@/lib/validations/commentaires-images";
import { origineAutorisee } from "@/lib/organisme/contexte";

const erreur = (message: string, status = 400) => Response.json({ ok: false, erreur: message }, { status });
const TROP_LOURDE = "Capture trop lourde : 5 Mo au plus.";
// L'image plus l'identifiant de la leçon et l'enveloppe du formulaire
const CORPS_MAX = TAILLE_MAX_IMAGE + 64 * 1024;

// Corps lu morceau par morceau et coupé dès qu'il dépasse la limite : rien de plus n'est gardé en mémoire.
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

class LimiteDuJour extends Error {}

// Capture jointe à une question ou une réponse, avant sa publication : formulaire multipart (fichier, leçon). Le serveur
// lit le vrai type dans les premiers octets, range l'image sur R2 (commentaires/<élève>/<id>) et crée la ligne
// ImageCommentaire sans message ; la publication l'y rattache (app/(eleve)/formations/commentaires.ts). Le navigateur
// n'écrit jamais directement dans l'espace. Une route plutôt qu'une action serveur : les actions plafonnent le corps à 1 Mo.
export async function POST(requete: Request) {
  // Même origine seulement : un autre site ne peut pas envoyer d'image au nom de l'élève.
  if (!origineAutorisee(requete.headers.get("origin"))) return erreur("Origine refusée.", 403);
  const utilisateur = await utilisateurCourant();
  if (!utilisateur) return erreur("Votre session a expiré. Reconnectez-vous.", 401);
  // Admin en aperçu (lib/apercu.ts) : la route, hors du proxy, voit l'admin réel ; la capture serait la sienne.
  if (await apercuActif()) return erreur(REFUS_APERCU.capture, 403);
  if (Number(requete.headers.get("content-length") ?? "") > CORPS_MAX) return erreur(TROP_LOURDE, 413);

  const corps = await lireCorps(requete);
  if (corps === "trop-lourd") return erreur(TROP_LOURDE, 413);
  let formulaire: FormData;
  try {
    formulaire = await new Response(corps, { headers: { "content-type": requete.headers.get("content-type") ?? "" } }).formData();
  } catch {
    return erreur("Envoi illisible. Réessayez.");
  }
  const v = envoiImageSchema.safeParse({ leconId: formulaire.get("leconId") });
  if (!v.success) return erreur("Leçon inconnue.");
  const { leconId } = v.data;
  if (!(await peutSuivreLecon(utilisateur, leconId))) return erreur("Cette leçon n’est pas accessible.", 404);

  const fichier = formulaire.get("fichier");
  if (!(fichier instanceof File) || fichier.size === 0) return erreur("Choisissez une image.");
  if (fichier.size > TAILLE_MAX_IMAGE) return erreur(TROP_LOURDE, 413);
  const contenu = await fichier.arrayBuffer();
  const octets = new Uint8Array(contenu);
  // Le type annoncé et l'extension ne comptent pas : seuls les premiers octets disent ce qu'est le fichier.
  const type = typeDeLImage(octets);
  if (!type) return erreur(`Ce fichier n’est pas une image ${FORMATS_IMAGE}.`, 415);
  const dimensions = dimensionsDeLImage(octets, type);
  if (!dimensions) return erreur("Cette image semble abîmée. Refaites la capture puis réessayez.", 415);
  if (imageTropGrande(dimensions)) return erreur("Image trop grande : 20 000 pixels de côté au plus.", 413);
  if (!r2Configure) return erreur("Le stockage des images n’est pas configuré.", 503);

  // Réservation sous verrou par élève : la limite du jour tient même avec plusieurs envois simultanés. Le journal
  // (et non les lignes d'images, effacées au ménage) compte les envois des dernières 24 h.
  const id = randomUUID().replaceAll("-", "");
  const cle = cleR2(`commentaires/${utilisateur.id}/${id}`);
  let activiteId: string;
  try {
    activiteId = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`captures:${utilisateur.id}`}))`;
      const envoyees = await tx.activite.count({
        where: { userId: utilisateur.id, type: "commentaire.capture_envoyee", createdAt: { gt: new Date(Date.now() - 86_400_000) } },
      });
      if (envoyees >= IMAGES_PAR_JOUR) throw new LimiteDuJour();
      await tx.imageCommentaire.create({ data: { id, userId: utilisateur.id, cle, type, taille: fichier.size, ...dimensions } });
      const journal = await tx.activite.create({
        data: { userId: utilisateur.id, type: "commentaire.capture_envoyee", details: { leconId, imageId: id, taille: fichier.size } },
        select: { id: true },
      });
      return journal.id;
    });
  } catch (e) {
    if (e instanceof LimiteDuJour) return erreur(`${IMAGES_PAR_JOUR} captures par jour au plus. Réessayez demain.`, 429);
    console.error("[commentaires] capture non enregistrée", e);
    return erreur("La capture n’a pas pu être enregistrée. Réessayez dans un instant.", 500);
  }

  try {
    await deposerObjet(cle, contenu, type);
  } catch (e) {
    console.error("[commentaires] envoi R2 impossible", e);
    // Rien n'est resté sur R2 : la ligne et l'envoi du jour sont rendus.
    await prisma
      .$transaction([prisma.imageCommentaire.deleteMany({ where: { id } }), prisma.activite.deleteMany({ where: { id: activiteId } })])
      .catch((x) => console.error("[commentaires] réservation de capture non rendue", id, x));
    await supprimerObjet(cle).catch(() => undefined);
    return erreur("La capture n’a pas pu être enregistrée. Réessayez dans un instant.", 502);
  }

  // Captures jamais publiées depuis 24 h et captures de messages supprimés : effacées après la réponse.
  after(() => menageImages(utilisateur.id).catch((e) => console.error("[commentaires] ménage des captures impossible", e)));
  return Response.json({ ok: true, image: { id, url: urlImage(id), ...dimensions } }, { status: 201 });
}
