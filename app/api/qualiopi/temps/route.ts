import { connection } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { fonctionActive } from "@/lib/fonctions";
import { partiesParis } from "@/lib/heure-paris";
import { utilisateurCourant } from "@/lib/session";

// Temps passé sur une leçon (Qualiopi, preuve de réalisation à distance) : components/lecon/suivi-temps.tsx envoie
// `{ leconId }` toutes les 30 s tant que la page est visible, la fenêtre active et l'élève présent (interaction ou vidéo
// en lecture dans les 5 dernières minutes). Compté seulement pour un élève inscrit (INSCRIT ou EN_COURS) à une session
// de la formation de la leçon. Une ligne TempsLecon par élève, leçon et jour de Paris ; chaque envoi ajoute le temps
// écoulé depuis la dernière mise à jour du jour de cet élève, toutes leçons confondues (deux onglets ne comptent pas
// double), plafonné à 45 s ; 30 s pour le premier envoi du jour. Les envois d'un même élève passent un par un (verrou par
// élève : des requêtes simultanées ne comptent pas chacune le plafond), 10 h au plus par jour, leçon publiée seulement,
// pendant les dates de la session (jusqu'au lendemain de sa fin).

const SANS_CACHE = { "Cache-Control": "private, no-store" };
const corpsSchema = z.object({ leconId: z.string().min(1).max(40) });
const PLAFOND_S = 45;
const PREMIER_S = 30;
const MAX_JOUR_S = 10 * 3600;

export async function POST(requete: Request) {
  await connection();
  const utilisateur = await utilisateurCourant().catch((erreur: unknown) => {
    console.error("[temps] session illisible", erreur);
    return undefined;
  });
  if (utilisateur === undefined) return Response.json({ erreur: "Temps non compté." }, { status: 500, headers: SANS_CACHE });
  if (!utilisateur) return Response.json({ erreur: "Connexion requise." }, { status: 401, headers: SANS_CACHE });
  // Qualiopi coupé dans les réglages (Fonctions) : rien n'est compté
  if (!(await fonctionActive("qualiopi"))) return new Response(null, { status: 204, headers: SANS_CACHE });
  const corps = corpsSchema.safeParse(await requete.json().catch(() => null));
  if (!corps.success) return Response.json({ erreur: "Leçon manquante." }, { status: 400, headers: SANS_CACHE });
  const { leconId } = corps.data;
  try {
    const lecon = await prisma.lecon.findUnique({ where: { id: leconId }, select: { statut: true, module: { select: { formationId: true } } } });
    if (!lecon || lecon.statut !== "PUBLIEE") return Response.json({ erreur: "Leçon introuvable." }, { status: 404, headers: SANS_CACHE });
    const maintenant = new Date();
    const inscrit = await prisma.inscription.count({
      where: {
        userId: utilisateur.id,
        statut: { in: ["INSCRIT", "EN_COURS"] },
        session: { formationId: lecon.module.formationId, debut: { lte: maintenant }, fin: { gte: new Date(maintenant.getTime() - 86_400_000) } },
      },
    });
    // Pas de session en cours pour cette formation : rien à compter, sans erreur
    if (!inscrit) return new Response(null, { status: 204, headers: SANS_CACHE });

    const jour = new Date(`${partiesParis(maintenant).jour}T00:00:00Z`);
    const secondes = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`temps:${utilisateur.id}`}))`;
      const total = await tx.tempsLecon.aggregate({ _sum: { secondes: true }, where: { userId: utilisateur.id, jour } });
      const deja = total._sum.secondes ?? 0;
      const derniere = await tx.tempsLecon.findFirst({ where: { userId: utilisateur.id, jour }, orderBy: { updatedAt: "desc" }, select: { updatedAt: true } });
      const ecoule = derniere ? Math.max(0, Math.min(PLAFOND_S, Math.round((Date.now() - derniere.updatedAt.getTime()) / 1000))) : PREMIER_S;
      const ajout = Math.max(0, Math.min(ecoule, MAX_JOUR_S - deja));
      const ligne = await tx.tempsLecon.upsert({
        where: { userId_leconId_jour: { userId: utilisateur.id, leconId, jour } },
        create: { userId: utilisateur.id, leconId, jour, secondes: ajout },
        update: { secondes: { increment: ajout } },
        select: { secondes: true },
      });
      return ligne.secondes;
    });
    return Response.json({ secondes }, { headers: SANS_CACHE });
  } catch (erreur) {
    console.error(`[temps] temps non compté (${utilisateur.id}, ${leconId})`, erreur);
    return Response.json({ erreur: "Temps non compté." }, { status: 500, headers: SANS_CACHE });
  }
}
