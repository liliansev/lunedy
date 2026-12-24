"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";
import { redirect } from "next/navigation";
import type { SourcePresence } from "@/generated/prisma/enums";
import { COOKIE_APERCU, COOKIE_RETOUR, DUREE_APERCU_SECONDES, ErreurApercu, ouvrirApercuSchema, preparerApercu } from "@/lib/apercu";
import {
  deciderSujet,
  ecrireInterrupteurBootcamp,
  ecrireReglagesBootcamp,
  ErreurBootcamp,
  invaliderEspaceTag,
  marquerTheme,
  noterPresence,
} from "@/lib/bootcamp-admin";
import { utilisateurCourant, utilisateurReel } from "@/lib/session";
import { FINE } from "@/lib/typographie";
import {
  type DecisionSujetEntree,
  deciderSujetSchema,
  enregistrerReglagesBootcampSchema,
  type PresenceEntree,
  presenceSchema,
  type ReglagesBootcampEntree,
  themeTraiteSchema,
} from "@/lib/validations/bootcamp";

// Actions de la page d'un groupe d'accès (/admin/groupes/<id>) : réglages du bootcamp, grille de présence, décision sur un sujet de
// projet, thèmes proposés, « Afficher en tant que membre ». Entrée validée par Zod en première ligne, puis rôle vérifié :
// un refus explicite plutôt qu'une page introuvable, comme les autres actions de l'administration.

type Resultat<T = null> = { ok: true; donnees: T } | { ok: false; erreur: string };

const REFUS = { ok: false as const, erreur: "Action réservée à l’administration. Reconnectez-vous." };
const premiereErreur = (e: { issues: { message: string }[] }) => ({ ok: false as const, erreur: e.issues[0]?.message ?? "Valeur invalide." });
// Écriture refusée par la base, cause inconnue : l'erreur est journalisée avec son contexte, l'interface dit quoi refaire.
const echec = (quoi: string) => ({ ok: false as const, erreur: `${quoi} Réessayez dans un instant.` });

async function admin() {
  const utilisateur = await utilisateurCourant();
  return utilisateur?.role === "ADMIN" ? utilisateur : null;
}

export async function enregistrerReglagesBootcamp(entree: { tagId: string; reglages: ReglagesBootcampEntree }): Promise<Resultat> {
  const v = enregistrerReglagesBootcampSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await admin())) return REFUS;
  try {
    invaliderEspaceTag(await ecrireReglagesBootcamp(v.data.tagId, v.data.reglages));
  } catch (erreur) {
    if (erreur instanceof ErreurBootcamp) return { ok: false, erreur: erreur.message };
    console.error(`[bootcamp] réglages non enregistrés (groupe d'accès ${v.data.tagId})`, erreur);
    return echec("Les réglages n’ont pas été enregistrés.");
  }
  return { ok: true, donnees: null };
}

// Un interrupteur du bootcamp, enregistré dès la bascule (comme les préférences de « Mon compte ») ; la consigne et la
// date limite gardent leur bouton « Enregistrer ».
const interrupteurSchema = z.object({
  tagId: z.string().min(1).max(60),
  // `lives` : l'accès aux lives du groupe (Tag.lives, lib/public-lives.ts), enregistré de la même façon
  interrupteur: z.enum(["suiviPresence", "themesLives", "sujetProjet", "lives"]),
  actif: z.boolean(),
});

export async function basculerReglageBootcamp(entree: z.input<typeof interrupteurSchema>): Promise<Resultat> {
  const v = interrupteurSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await admin())) return REFUS;
  try {
    invaliderEspaceTag(await ecrireInterrupteurBootcamp(v.data.tagId, v.data.interrupteur, v.data.actif));
    // L'accès aux lives change la page des lives, le catalogue et la vitrine des offres qui donnent le groupe.
    if (v.data.interrupteur === "lives") revalidatePath("/", "layout");
  } catch (erreur) {
    if (erreur instanceof ErreurBootcamp) return { ok: false, erreur: erreur.message };
    console.error(`[bootcamp] réglage non enregistré (groupe d'accès ${v.data.tagId}, ${v.data.interrupteur})`, erreur);
    return echec("Le réglage n’a pas été enregistré.");
  }
  return { ok: true, donnees: null };
}

// Rend la présence enregistrée (null : absent), pour que la case suive même si le serveur a gardé une autre origine.
export async function changerPresence(entree: PresenceEntree): Promise<Resultat<{ source: SourcePresence | null }>> {
  const v = presenceSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await admin())) return REFUS;
  try {
    const { tag, source } = await noterPresence(v.data);
    invaliderEspaceTag(tag);
    return { ok: true, donnees: { source } };
  } catch (erreur) {
    if (erreur instanceof ErreurBootcamp) return { ok: false, erreur: erreur.message };
    console.error(`[bootcamp] présence non enregistrée (live ${v.data.evenementId}, élève ${v.data.userId})`, erreur);
    return echec("La présence n’a pas été enregistrée.");
  }
}

// `avertissement` : décision enregistrée, mais l'e-mail au participant n'est pas parti.
export async function deciderSujetProjet(entree: {
  sujetId: string;
  version: string;
  decision: DecisionSujetEntree;
}): Promise<Resultat<{ avertissement: string | null }>> {
  const v = deciderSujetSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  const qui = await admin();
  if (!qui) return REFUS;
  try {
    const { tag, participant, erreurEnvoi } = await deciderSujet(v.data, qui);
    invaliderEspaceTag(tag);
    return {
      ok: true,
      donnees: {
        avertissement: erreurEnvoi
          ? `Décision enregistrée, visible dans l’espace de l’élève, mais l’e-mail à ${participant.email} n’est pas parti${FINE}: ${erreurEnvoi}. Prévenez ${participant.nom} autrement.`
          : null,
      },
    };
  } catch (erreur) {
    if (erreur instanceof ErreurBootcamp) return { ok: false, erreur: erreur.message };
    console.error(`[bootcamp] décision non enregistrée (sujet ${v.data.sujetId})`, erreur);
    return echec("La décision n’a pas été enregistrée.");
  }
}

export async function changerTheme(entree: { themeId: string; traite: boolean }): Promise<Resultat> {
  const v = themeTraiteSchema.safeParse(entree);
  if (!v.success) return premiereErreur(v.error);
  if (!(await admin())) return REFUS;
  try {
    for (const tag of await marquerTheme(v.data.themeId, v.data.traite)) invaliderEspaceTag(tag);
  } catch (erreur) {
    if (erreur instanceof ErreurBootcamp) return { ok: false, erreur: erreur.message };
    console.error(`[bootcamp] thème non mis à jour (${v.data.themeId})`, erreur);
    return echec("Le thème n’a pas été mis à jour.");
  }
  return { ok: true, donnees: null };
}

// « Afficher en tant que membre » : l'espace élève tel que le voit un élève qui n'a que ce groupe (lib/apercu.ts). Rôle
// vérifié sur l'utilisateur réel (jamais sur un aperçu en cours), compte d'aperçu préparé, cookie posé (la clé du tag
// seulement), puis l'accueil de l'élève. Refus clair pour un groupe inconnu ou archivé. Formulaire (useActionState) :
// la redirection est suivie par le routeur.
export async function afficherEnTantQueMembre(_etat: Resultat | null, donnees: FormData): Promise<Resultat> {
  const v = ouvrirApercuSchema.safeParse({ tagId: donnees.get("tagId") });
  if (!v.success) return { ok: false, erreur: "Groupe d’accès inconnu. Rechargez la page." };
  const reel = await utilisateurReel();
  if (reel?.role !== "ADMIN") return REFUS;
  let cle: string;
  try {
    ({ cle } = await preparerApercu(reel, v.data.tagId));
  } catch (erreur) {
    if (erreur instanceof ErreurApercu) return { ok: false, erreur: erreur.message };
    console.error(`[apercu] compte d'aperçu non préparé (groupe d'accès ${v.data.tagId}, admin ${reel.id})`, erreur);
    return echec("L’aperçu n’a pas pu s’ouvrir.");
  }
  const magasin = await cookies();
  magasin.set(COOKIE_APERCU, cle, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: DUREE_APERCU_SECONDES,
  });
  // « Revenir à l'admin » ramène à la page du groupe, pas à une page quittée par un « Espace élève » d'avant
  magasin.delete(COOKIE_RETOUR);
  redirect("/");
}
