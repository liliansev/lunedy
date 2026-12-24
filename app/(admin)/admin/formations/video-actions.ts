"use server";

import { prisma } from "@/lib/db";
import { utilisateurCourant } from "@/lib/session";
import { infosVimeo } from "@/lib/vimeo";
import { idVimeoDepuisLien, relierVimeoSchema } from "@/lib/validations/vimeo";

type Resultat<T = null> = { ok: true; donnees: T } | { ok: false; erreur: string };

// Vidéo d'une leçon : l'admin envoie la vidéo sur son compte Vimeo, puis colle ici son lien. La leçon prend
// l'identifiant et la durée donnés par Vimeo ; la copie HLS R2 éventuelle (videoCle) est détachée, pour que les élèves
// ne retombent jamais sur l'ancienne vidéo si Vimeo ne répond pas. La vidéo doit appartenir au compte du jeton
// VIMEO_TOKEN (sinon Vimeo ne donne pas son lien de lecture).
export async function relierVideoVimeo(entree: {
  id: string;
  lien: string;
}): Promise<Resultat<{ vimeoId: string; dureeSecondes: number | null; lisible: boolean }>> {
  const v = relierVimeoSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: v.error.issues[0]?.message ?? "Lien invalide." };
  const utilisateur = await utilisateurCourant();
  if (utilisateur?.role !== "ADMIN") return { ok: false, erreur: "Action réservée à l’administration. Reconnectez-vous." };
  const lecon = await prisma.lecon.findUnique({ where: { id: v.data.id }, select: { type: true } });
  if (!lecon) return { ok: false, erreur: "Cette leçon n’existe plus. Rechargez la page." };
  if (lecon.type !== "VIDEO") return { ok: false, erreur: "Cette leçon n’est pas une vidéo. Rechargez la page." };
  const vimeoId = idVimeoDepuisLien(v.data.lien)!;
  const infos = await infosVimeo(vimeoId);
  if (!infos.ok) return infos;
  await prisma.lecon.update({
    where: { id: v.data.id },
    data: { vimeoId, videoCle: null, ...(infos.dureeSecondes ? { dureeSecondes: infos.dureeSecondes } : {}) },
  });
  return { ok: true, donnees: { vimeoId, dureeSecondes: infos.dureeSecondes, lisible: infos.lisible } };
}
