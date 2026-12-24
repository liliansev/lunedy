import { after } from "next/server";
import { apercuActif, REFUS_APERCU } from "@/lib/apercu";
import { atelierDeLecon, depotDeLEleve } from "@/lib/atelier";
import { prisma } from "@/lib/db";
import { appliquerApresLaReponse, emettreLivrable } from "@/lib/declencheurs-automatisations";
import { peutSuivreLecon } from "@/lib/formation";
import { marquerTerminee } from "@/lib/progression";
import { cleR2, deposerObjet, r2Configure, supprimerObjet } from "@/lib/r2";
import { utilisateurCourant } from "@/lib/session";
import { depotSchema, DEPOTS_PAR_JOUR, TAILLE_MAX_DEPOT, TYPES_DEPOT } from "@/lib/validations/atelier";
import { origineAutorisee } from "@/lib/organisme/contexte";

const erreur = (message: string, status = 400) => Response.json({ ok: false, erreur: message }, { status });
// Le fichier plus les champs texte et l'enveloppe du formulaire
const CORPS_MAX = TAILLE_MAX_DEPOT + 512 * 1024;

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

// Dépôt d'un livrable d'atelier : formulaire multipart (fichier, lien, message), le fichier part sur R2 depuis le serveur.
// Une route plutôt qu'une action serveur : les actions plafonnent le corps à 1 Mo.
export async function POST(requete: Request, { params }: RouteContext<"/api/ateliers/[leconId]/depot">) {
  // Même origine seulement : un autre site ne peut pas déposer au nom de l'élève.
  if (!origineAutorisee(requete.headers.get("origin"))) return erreur("Origine refusée.", 403);
  const utilisateur = await utilisateurCourant();
  if (!utilisateur) return erreur("Votre session a expiré. Reconnectez-vous.", 401);
  // Admin en aperçu (lib/apercu.ts) : la route, hors du proxy, voit l'admin réel ; le livrable (et la leçon validée)
  // seraient les siens.
  if (await apercuActif()) return erreur(REFUS_APERCU.depot, 403);
  const { leconId } = await params;
  const lecon = await peutSuivreLecon(utilisateur, leconId);
  if (!lecon || lecon.type !== "ATELIER") return erreur("Cet atelier n’est pas accessible.", 404);
  if (!(await atelierDeLecon(leconId))) return erreur("Cet atelier n’a pas encore de consigne.", 409);

  const recents = await prisma.activite.count({
    where: {
      userId: utilisateur.id,
      type: "atelier.depose",
      createdAt: { gt: new Date(Date.now() - 86_400_000) },
      details: { path: ["leconId"], equals: leconId },
    },
  });
  if (recents >= DEPOTS_PAR_JOUR) return erreur(`${DEPOTS_PAR_JOUR} livrables au plus par jour sur un même atelier. Réessayez demain.`, 429);

  const declare = Number(requete.headers.get("content-length") ?? "");
  if (declare > CORPS_MAX) return erreur("Fichier trop lourd : 20 Mo au plus.", 413);
  const corps = await lireCorps(requete);
  if (corps === "trop-lourd") return erreur("Fichier trop lourd : 20 Mo au plus.", 413);
  let formulaire: FormData;
  try {
    formulaire = await new Response(corps, { headers: { "content-type": requete.headers.get("content-type") ?? "" } }).formData();
  } catch {
    return erreur("Envoi illisible. Réessayez.");
  }
  const v = depotSchema.safeParse({ lien: String(formulaire.get("lien") ?? ""), message: String(formulaire.get("message") ?? "") });
  if (!v.success) return erreur(v.error.issues[0]?.message ?? "Livrable invalide.");
  const fichier = formulaire.get("fichier");
  const aUnFichier = fichier instanceof File && fichier.size > 0;
  if (!aUnFichier && !v.data.lien) return erreur("Joignez un fichier ou collez un lien vers votre livrable.");

  let cle: string | null = null;
  if (aUnFichier) {
    if (fichier.size > TAILLE_MAX_DEPOT) return erreur("Fichier trop lourd : 20 Mo au plus.", 413);
    const extension = fichier.name.split(".").pop()?.toLowerCase() ?? "";
    const type = TYPES_DEPOT[extension];
    if (!type) return erreur(`Format non accepté. Formats possibles : ${Object.keys(TYPES_DEPOT).join(", ")}.`);
    if (!r2Configure) return erreur("Le stockage des fichiers n’est pas configuré.", 503);
    const nom = fichier.name
      .normalize("NFC")
      .replace(/[^\p{L}\p{N}._ -]/gu, "-")
      .replace(/\s+/g, " ")
      .slice(-120);
    cle = cleR2(`ateliers/${leconId}/${utilisateur.id}/${Date.now()}-${nom}`);
    try {
      await deposerObjet(cle, await fichier.arrayBuffer(), type);
    } catch (e) {
      console.error("[ateliers] envoi R2 impossible", e);
      return erreur("Le fichier n’a pas pu être enregistré. Réessayez dans un instant.", 502);
    }
  }

  // Un nouveau dépôt remplace le précédent qui attendait encore un retour ; les dépôts déjà corrigés restent (historique).
  // Automatisations « livrable déposé » (lib/declencheurs-automatisations.ts) : un événement par dépôt, remplacement
  // compris (nouveau dépôt), écrit avec lui ; son échec n'annule pas le dépôt. Appliquées après la réponse.
  let remplaces: (string | null)[] = [];
  let evenements: string[] = [];
  try {
    ({ remplaces, evenements } = await prisma.$transaction(async (tx) => {
      const anciens = await tx.depotAtelier.findMany({ where: { userId: utilisateur.id, leconId, statut: "DEPOSE" }, select: { id: true, fichier: true } });
      await tx.depotAtelier.deleteMany({ where: { id: { in: anciens.map((a) => a.id) } } });
      const depot = await tx.depotAtelier.create({
        data: { userId: utilisateur.id, leconId, lien: v.data.lien || null, fichier: cle, message: v.data.message || null },
        select: { id: true },
      });
      await tx.activite.create({ data: { userId: utilisateur.id, type: "atelier.depose", details: { leconId } } });
      return { remplaces: anciens.map((a) => a.fichier), evenements: await emettreLivrable(tx, { type: "LIVRABLE_DEPOSE", depotId: depot.id }) };
    }));
  } catch (e) {
    console.error("[ateliers] dépôt non enregistré", e);
    if (cle) await supprimerObjet(cle).catch((x) => console.error("[ateliers] fichier orphelin sur R2", cle, x));
    return erreur("Votre livrable n’a pas pu être enregistré. Réessayez dans un instant.", 500);
  }
  appliquerApresLaReponse(evenements, "ateliers");
  // Fichiers des dépôts remplacés, effacés après la réponse
  const aEffacer = remplaces.filter((f): f is string => f !== null);
  if (aEffacer.length) after(() => Promise.all(aEffacer.map((f) => supprimerObjet(f))).catch((e) => console.error("[ateliers] ancien fichier non effacé", e)));

  // Le dépôt valide la leçon. Un échec ici n'annule pas le dépôt : la page le rattrape.
  await marquerTerminee(utilisateur.id, { id: leconId, moduleId: lecon.moduleId }).catch((e) => console.error("[ateliers] leçon non validée", e));
  return Response.json({ ok: true, depot: await depotDeLEleve(utilisateur.id, leconId) });
}
