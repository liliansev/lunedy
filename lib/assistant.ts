import "server-only";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { type AccesFormation, formationsDeLEleve } from "@/lib/catalogue";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { leconDetail } from "@/lib/formation";
import { organismeCourant } from "@/lib/organisme/contexte";
import { rechercher, type Segment } from "@/lib/recherche";
import type { UtilisateurCourant } from "@/lib/session";

// Ce que l'agent du chat d'aide (n8n, lib/chat.ts) lit de la plateforme, au nom d'un élève : ses formations et son accès,
// une recherche dans ses formations, le texte d'une leçon. Toujours avec les règles de l'élève (lib/formation.ts,
// lib/recherche.ts) : rien d'une formation qu'il n'a pas, ni d'un module pas encore ouvert, ni d'une leçon que l'ordre
// du programme lui ferme. Jamais les réponses d'un quiz ni la correction type d'un atelier (données de la leçon) : seul
// le texte. Lecture seule, avec sa propre clé (ASSISTANT_API_KEY), organisme unique seulement.

export function cleAssistantValide(request: Request) {
  const attendue = env.ASSISTANT_API_KEY;
  if (!attendue || !organismeCourant().unique) return false;
  const recue = Buffer.from(request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "");
  const cle = Buffer.from(attendue);
  return recue.length === cle.length && timingSafeEqual(recue, cle);
}

export const emailSchema = z.email().transform((e) => e.trim().toLowerCase());

// Seulement un compte d'élève : l'agent ne lit jamais l'espace d'un admin, d'un formateur ou d'un juré.
export async function eleveParEmail(email: string): Promise<UtilisateurCourant | null> {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, name: true, email: true, role: true } });
  if (!user || user.role !== "ELEVE") return null;
  return { id: user.id, nom: user.name, email: user.email, role: "ELEVE", apercu: null };
}

const DATE = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "long", year: "numeric" });

function accesEnClair(acces: AccesFormation) {
  switch (acces.etat) {
    case "a_vie":
      return "accès à vie";
    case "abonnement":
      return "accès par abonnement en cours";
    case "jusquau":
      return `accès jusqu'au ${DATE.format(acces.fin)}`;
    case "termine":
      return acces.retire ? "accès retiré" : acces.le ? `accès terminé le ${DATE.format(acces.le)}` : "accès terminé";
  }
}

const adresse = (chemin: string) => `${organismeCourant().urlApp}${chemin}`;
const texte = (segments: Segment[] | null) => (segments ? segments.map((s) => s.texte).join("") : null);

export async function resumeEleve(utilisateur: UtilisateurCourant) {
  const formations = await formationsDeLEleve(utilisateur.id);
  return {
    prenom: utilisateur.nom.split(/\s+/)[0] ?? utilisateur.nom,
    formations: formations.map((f) => ({
      titre: f.titre,
      adresse: adresse(`/formations/${f.slug}`),
      lecons_terminees: f.terminees,
      lecons_total: f.totalLecons,
      terminee: f.termineeLe !== null,
      acces: accesEnClair(f.acces),
    })),
  };
}

export async function rechercheEleve(utilisateur: UtilisateurCourant, requete: string, limite: number) {
  const { resultats, total } = await rechercher(utilisateur, requete, { limite, largeurExtrait: 400 });
  return {
    total,
    resultats: resultats.map((r) => ({
      genre: r.genre,
      titre: texte(r.titre),
      formation: r.formation,
      module: r.module,
      adresse: adresse(r.href),
      extrait: texte(r.extrait),
      chapitre: r.chapitre ? `${texte(r.chapitre.titre)} (à ${r.chapitre.moment})` : null,
      ouverte: !r.ouvreLe && !r.apres,
      fermee_jusqua: r.ouvreLe,
      ouverte_apres: r.apres,
    })),
  };
}

// Texte d'une leçon, retrouvée par son adresse (« https://…/formations/<formation>/<leçon> » ou le chemin seul).
const TEXTE_MAX = 15_000;
export const CHEMIN_LECON = /\/formations\/([^/?#\s]+)\/([^/?#\s]+)/;

export async function texteDeLecon(utilisateur: UtilisateurCourant, slugFormation: string, slugLecon: string) {
  const detail = await leconDetail(utilisateur, decodeURIComponent(slugFormation), decodeURIComponent(slugLecon));
  if (!detail) return null;
  const { lecon, formation } = detail;
  const base = {
    titre: lecon.titre,
    type: lecon.type,
    formation: formation.titre,
    module: lecon.module,
    adresse: adresse(`/formations/${formation.slug}/${lecon.slug}`),
    duree_video_minutes: lecon.type === "VIDEO" && lecon.dureeSecondes ? Math.round(lecon.dureeSecondes / 60) : null,
    terminee: lecon.terminee,
  };
  // Fermée pour l'élève (lib/formation.ts, leconDetail) : rien du contenu n'a été lu
  if (lecon.bloqueePar || lecon.fermeJusquau)
    return {
      ...base,
      ouverte: false,
      raison: lecon.bloqueePar ? `s'ouvre quand l'élève aura terminé « ${lecon.bloqueePar.titre} »` : "module pas encore ouvert",
      texte: null,
    };
  const brut = lecon.contenuMd ?? "";
  return { ...base, ouverte: true, texte: brut.length > TEXTE_MAX ? `${brut.slice(0, TEXTE_MAX)}\n\n[…texte coupé]` : brut };
}
