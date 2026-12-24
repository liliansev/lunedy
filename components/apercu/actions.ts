"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  ACCUEIL_ELEVE_ADMIN,
  COOKIE_APERCU,
  COOKIE_RETOUR,
  cookieApercu,
  DUREE_APERCU_SECONDES,
  ENTETE_CHEMIN,
  ErreurApercu,
  eleveDeTest,
  estCheminAdmin,
  lireCookieApercu,
  preparerApercu,
  preparerMiroir,
  retourAdminSchema,
  signatureCible,
  terminerApercu,
  voirEnTantQueSchema,
} from "@/lib/apercu";
import { prisma } from "@/lib/db";
import { plier } from "@/lib/plier";
import { rechercherElevesAdmin } from "@/lib/recherche-admin";
import { apercuDemande, etatApercu, utilisateurReel } from "@/lib/session";
import { listeTagsAdmin } from "@/lib/tags";
import { LONGUEUR_MAX, LONGUEUR_MIN } from "@/lib/validations/recherche";

// Cookies de l'aperçu : une demi-journée (DUREE_APERCU_SECONDES), lus par le serveur seulement.
const OPTIONS_COOKIE = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: DUREE_APERCU_SECONDES,
} as const;

// « Revenir à l'admin » (bande de l'aperçu, components/apercu/bandeau-apercu.tsx) : le cookie est effacé, le compte
// d'aperçu perd ses accès ouverts et le miroir est vidé (lib/apercu.ts, terminerApercu), puis retour sur la page de
// l'administration d'où « Espace élève » est parti (cookie `lms_apercu_retour`), sinon sur la page du groupe d'accès ou
// la fiche de l'élève qu'on regardait. Postée depuis l'espace élève, l'action lit l'utilisateur réel : en aperçu,
// utilisateurCourant() serait le compte d'aperçu.
// Effacer les cookies ne demande aucun droit : sans admin connecté, l'action ne fait que ça et ramène à l'accueil.
export async function revenirALAdmin() {
  const magasin = await cookies();
  const demande = lireCookieApercu(magasin.get(COOKIE_APERCU)?.value);
  const retour = retourAdminSchema.safeParse(magasin.get(COOKIE_RETOUR)?.value);
  magasin.delete(COOKIE_APERCU);
  magasin.delete(COOKIE_RETOUR);

  const reel = await utilisateurReel();
  if (reel?.role !== "ADMIN") redirect("/");

  let destination = retour.success ? retour.data : demande?.type === "eleve" ? "/admin/eleves" : "/admin/groupes";
  try {
    await terminerApercu(reel.id);
    // Sans page quittée (aperçu ouvert depuis l'administration) : la page du groupe ou la fiche de l'élève. Avec, elle
    // l'emporte, quel que soit l'aperçu choisi ensuite (« Changer »).
    if (!retour.success && demande?.type === "groupe") {
      const tag = await prisma.tag.findUnique({ where: { cle: demande.cle }, select: { id: true } });
      if (tag) destination = `/admin/groupes/${tag.id}`;
    } else if (!retour.success && demande?.type === "eleve") {
      const eleve = await prisma.user.findUnique({ where: { id: demande.id }, select: { id: true } });
      if (eleve) destination = `/admin/eleves/${eleve.id}`;
    }
  } catch (erreur) {
    // Le cookie est déjà effacé : l'admin retrouve son espace ; le compte d'aperçu sera remis à zéro au prochain aperçu.
    console.error(`[apercu] accès du compte d'aperçu non retirés (admin ${reel.id})`, erreur);
  }
  redirect(destination);
}

// État de l'aperçu pour la page où l'on est (l'action est postée sur son adresse) : « <cible>:<appliqué> » (la clé du
// groupe, ou « eleve:<identifiant> »), ou vide hors aperçu (et pour qui n'est pas admin). Lu par
// components/apercu/suivi-apercu.tsx pour savoir si la mise en page partagée (bande, barre latérale) affichée est encore
// la bonne.
export async function signatureApercu(): Promise<string> {
  const apercu = await etatApercu();
  return apercu ? `${signatureCible(apercu.cible)}:${apercu.applique}` : "";
}

type Resultat<T> = { ok: true; donnees: T } | { ok: false; erreur: string; session?: true };
const SESSION = { ok: false, erreur: "Votre session a expiré. Reconnectez-vous.", session: true } as const;
const RESERVE = { ok: false, erreur: "Réservé à l’administration." } as const;

export type GroupeCible = { id: string; nom: string; eleves: number };
export type EleveCible = { id: string; nom: string; email: string };
export type CiblesApercu = { groupes: GroupeCible[]; eleves: EleveCible[]; autresEleves: number };
const ELEVES_MONTRES = 8;

// Fenêtre « Voir en tant que » (components/apercu/voir-en-tant-que.tsx) : les groupes d'accès non archivés (tous sans
// saisie, sinon ceux dont le nom contient la saisie) et, dès deux caractères, les élèves trouvés par leur nom ou leur
// adresse (8 au plus, `autresEleves` dit combien restent). Réservée à l'admin réellement connecté : la fenêtre s'ouvre
// aussi depuis l'espace élève, où utilisateurCourant() peut être un compte d'aperçu.
export async function ciblesVoirEnTantQue(entree: { q: string }): Promise<Resultat<CiblesApercu>> {
  const q = typeof entree?.q === "string" ? entree.q.trim().slice(0, LONGUEUR_MAX) : "";
  try {
    const reel = await utilisateurReel();
    if (!reel) return SESSION;
    if (reel.role !== "ADMIN") return RESERVE;
    const cherche = plier(q);
    const [tags, trouves] = await Promise.all([
      listeTagsAdmin(),
      q.length >= LONGUEUR_MIN ? rechercherElevesAdmin(q, ELEVES_MONTRES) : { eleves: [], total: 0 },
    ]);
    const groupes = tags
      .filter((t) => !t.archiveLe && (!cherche || plier(t.nom).includes(cherche)))
      .map((t) => ({ id: t.id, nom: t.nom, eleves: t.elevesActifs }));
    return { ok: true, donnees: { groupes, eleves: trouves.eleves, autresEleves: Math.max(0, trouves.total - trouves.eleves.length) } };
  } catch (erreur) {
    console.error("[apercu] cibles de « Voir en tant que » non lues", erreur);
    return { ok: false, erreur: "La liste n’a pas pu se charger. Réessayez dans un instant." };
  }
}

// Ouvre l'aperçu choisi dans la fenêtre : un groupe d'accès (compte d'aperçu qui n'a que lui) ou un élève (miroir de ses
// accès et de sa progression, lib/apercu.ts), puis pose le cookie. Le navigateur recharge ensuite l'accueil de l'espace
// élève en entier (pas de redirection ici) : mise en page, tiroirs et fenêtres repartent de zéro.
export async function voirEnTantQue(entree: unknown): Promise<Resultat<null>> {
  const v = voirEnTantQueSchema.safeParse(entree);
  if (!v.success) return { ok: false, erreur: "Choix inconnu. Rouvrez la fenêtre." };
  const reel = await utilisateurReel();
  if (!reel) return SESSION;
  if (reel.role !== "ADMIN") return RESERVE;
  let valeur: string;
  try {
    valeur =
      v.data.type === "groupe"
        ? cookieApercu({ type: "groupe", cle: (await preparerApercu(reel, v.data.id)).cle })
        : cookieApercu({ type: "eleve", id: (await preparerMiroir(reel, v.data.id)).id });
  } catch (erreur) {
    if (erreur instanceof ErreurApercu) return { ok: false, erreur: erreur.message };
    console.error(`[apercu] aperçu non préparé (${v.data.type} ${v.data.id}, admin ${reel.id})`, erreur);
    return { ok: false, erreur: "L’aperçu n’a pas pu s’ouvrir. Réessayez dans un instant." };
  }
  const magasin = await cookies();
  magasin.set(COOKIE_APERCU, valeur, OPTIONS_COOKIE);
  // Choisi depuis l'administration (fiche, liste, barre) : « Revenir à l'admin » mène à la fiche ou au groupe, comme
  // avant. « Changer », depuis l'espace élève, garde la page d'où « Espace élève » est parti.
  if (estCheminAdmin((await headers()).get(ENTETE_CHEMIN))) magasin.delete(COOKIE_RETOUR);
  return { ok: true, donnees: null };
}

// « Espace élève » : un clic ouvre l'espace élève tel que le voit l'élève de test (lib/apercu.ts, eleveDeTest : Make
// finie, n8n en cours, lives), par le miroir. Un aperçu encore ouvert (groupe ou élève choisi par « Changer ») est
// repris tel quel. `depuis` : la page de l'administration quittée, gardée pour « Revenir à l'admin » (cookie
// `lms_apercu_retour`, ignoré s'il n'est pas un chemin de /admin). Sans élève de test, l'espace s'ouvre avec le compte
// de l'admin, comme avant (`apercu` faux), sur ACCUEIL_ELEVE_ADMIN : l'accueil « / » renvoie l'admin lui-même vers
// l'administration. Le navigateur charge ensuite `adresse` en entier, comme après « Voir en tant que ».
export async function ouvrirEspaceEleve(depuis: unknown): Promise<Resultat<{ apercu: boolean; adresse: string }>> {
  const reel = await utilisateurReel();
  if (!reel) return SESSION;
  if (reel.role !== "ADMIN") return RESERVE;
  const magasin = await cookies();
  try {
    let apercu = (await apercuDemande()) !== null;
    if (!apercu) {
      const eleve = await eleveDeTest();
      if (eleve) {
        magasin.set(COOKIE_APERCU, cookieApercu({ type: "eleve", id: (await preparerMiroir(reel, eleve.id)).id }), OPTIONS_COOKIE);
        apercu = true;
      }
    }
    const retour = retourAdminSchema.safeParse(depuis);
    if (apercu && retour.success) magasin.set(COOKIE_RETOUR, retour.data, OPTIONS_COOKIE);
    else magasin.delete(COOKIE_RETOUR);
    return { ok: true, donnees: { apercu, adresse: apercu ? "/" : ACCUEIL_ELEVE_ADMIN } };
  } catch (erreur) {
    if (erreur instanceof ErreurApercu) return { ok: false, erreur: erreur.message };
    console.error(`[apercu] espace élève non ouvert en aperçu (admin ${reel.id})`, erreur);
    return { ok: false, erreur: "L’espace élève n’a pas pu s’ouvrir en aperçu. Réessayez dans un instant." };
  }
}
