import "server-only";
import { envoiOrganisme } from "@/lib/email";
import { cache } from "react";
import type { Prisma } from "@/generated/prisma/client";
import { accesActif } from "@/lib/acces";
import { SANS_APERCU } from "@/lib/apercu";
import { prisma } from "@/lib/db";
import { prochainLive } from "@/lib/evenements";
import type { UtilisateurCourant } from "@/lib/session";
import { typographie } from "@/lib/typographie";

// Lectures des réglages du site autres que lib/reglages.ts : liens de la barre latérale, pastille « en direct » des
// Lives, sujets de vidéos proposés, domaine d'envoi des e-mails.

// ——— Navigation de l'élève (barre latérale et tiroir : lu une fois par requête)

export type LienVisible = { id: string; libelle: string; url: string };

// Un lien sans tag est visible de tous ; un lien à tags, de ceux qui ont un accès actif à l'un d'eux (même règle
// d'accès actif que le reste du code, lib/acces.ts). L'administration les voit tous, comme les lives.
export const liensVisibles = cache(async (utilisateur: UtilisateurCourant): Promise<LienVisible[]> => {
  const liens = await prisma.lienNavigation.findMany({
    where:
      utilisateur.role === "ADMIN"
        ? {}
        : { OR: [{ tags: { none: {} } }, { tags: { some: { acces: { some: { userId: utilisateur.id, ...accesActif() } } } } }] },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: { id: true, libelle: true, url: true },
  });
  // Saisis par l'admin : espaces fines et apostrophes typographiques
  return liens.map((l) => ({ ...l, libelle: typographie(l.libelle) }));
});

// Au-delà, le prochain live ne concerne pas la page ouverte : il n'est pas transmis (la barre le relit toutes les
// 5 minutes, il arrivera à temps).
const HORIZON_MS = 24 * 3_600_000;

// Prochain live que l'utilisateur voit (en cours ou à venir dans les 24 h, null sinon) et l'heure de la lecture. Lu
// par prochainLive (lib/evenements.ts, mêmes règles d'accès que la page des lives) pour le rendu de la barre et pour
// sa relecture (GET /api/evenements/prochain) ; la barre en déduit la pastille « en direct » et la rallume ou
// l'éteint d'elle-même à l'heure (components/liens-navigation.tsx).
export type LiveDuMenu = { live: { debut: Date; fin: Date } | null; lu: Date };

export const liveDuMenu = cache(async (utilisateur: UtilisateurCourant): Promise<LiveDuMenu> => {
  const lu = new Date();
  const live = await prochainLive(utilisateur);
  if (!live || live.debut.getTime() - lu.getTime() > HORIZON_MS) return { live: null, lu };
  // La fin, pour éteindre la pastille à la fin du live
  return { live: { debut: live.debut, fin: live.fin }, lu };
});

// ——— Administration (/admin/reglages)

export function liensAdmin() {
  return prisma.lienNavigation.findMany({
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: { id: true, libelle: true, url: true, tags: { orderBy: { createdAt: "asc" }, select: { cle: true, nom: true, couleur: true } } },
  });
}
export type LienAdmin = Awaited<ReturnType<typeof liensAdmin>>[number];

// Valeurs saisies, sans défaut (le formulaire montre les champs vides comme vides) ; non mises en cache.
export async function reglagesSaisis() {
  const r = await prisma.reglages.findUnique({ where: { id: "unique" }, select: { contact: true, expediteurNom: true, expediteurEmail: true, aideMd: true } });
  return { contact: r?.contact ?? null, expediteurNom: r?.expediteurNom ?? "", expediteurEmail: r?.expediteurEmail ?? "", aideMd: r?.aideMd ?? "" };
}

const selectionSuggestion = { id: true, texte: true, createdAt: true, traiteeLe: true, user: { select: { id: true, name: true, email: true } } } as const;

// Sujets proposés par les comptes d'aperçu des admins (lib/apercu.ts) : ni listés ni comptés ; un auteur parti (userId
// vide) reste.
const HORS_APERCU = { OR: [{ userId: null }, { user: SANS_APERCU }] } satisfies Prisma.SuggestionWhereInput;

// Page « Sujets proposés » (/admin/sujets, 2026-11-13) : les sujets d'un segment (à traiter, les plus récents d'abord ;
// traités, les derniers traités d'abord), et le compte des deux segments.
export const SUJETS_PAR_PAGE = 200;
export async function sujetsAdmin(filtre: "a-traiter" | "traites") {
  const ATraiter = { traiteeLe: null, ...HORS_APERCU } satisfies Prisma.SuggestionWhereInput;
  const Traites = { traiteeLe: { not: null }, ...HORS_APERCU } satisfies Prisma.SuggestionWhereInput;
  const [aTraiter, traites, sujets] = await Promise.all([
    prisma.suggestion.count({ where: ATraiter }),
    prisma.suggestion.count({ where: Traites }),
    prisma.suggestion.findMany({
      where: filtre === "a-traiter" ? ATraiter : Traites,
      orderBy: filtre === "a-traiter" ? { createdAt: "desc" } : { traiteeLe: "desc" },
      take: SUJETS_PAR_PAGE,
      select: selectionSuggestion,
    }),
  ]);
  return { compteurs: { "a-traiter": aTraiter, traites }, sujets };
}
export type SujetAdmin = Awaited<ReturnType<typeof sujetsAdmin>>["sujets"][number];

// Compteur de la navigation d'administration (« Sujets proposés »)
export function suggestionsATraiter() {
  return prisma.suggestion.count({ where: { traiteeLe: null, ...HORS_APERCU } });
}

// Domaine validé chez Resend : celui de EMAIL_FROM (« Nom <adresse@domaine> » ou l'adresse seule). Sans EMAIL_FROM
// (développement), null : tout domaine est accepté.
export function domaineEnvoi() {
  const domaine = envoiOrganisme().emailFrom?.match(/@([^\s>]+)\s*>?\s*$/)?.[1];
  return domaine ? domaine.toLowerCase() : null;
}
