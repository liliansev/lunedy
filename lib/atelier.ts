import "server-only";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { SANS_APERCU } from "@/lib/apercu";
import { prisma } from "@/lib/db";
import { donneesAtelierSchema, type DonneesAtelier } from "@/lib/validations/atelier";

export async function atelierDeLecon(leconId: string): Promise<DonneesAtelier | null> {
  const lecon = await prisma.lecon.findUnique({ where: { id: leconId }, select: { type: true, donnees: true } });
  if (lecon?.type !== "ATELIER") return null;
  const lu = donneesAtelierSchema.safeParse(lecon.donnees);
  return lu.success ? lu.data : null;
}

// Nom lisible d'un fichier déposé : la fin de sa clé R2, sans l'horodatage.
export const nomDuFichier = (cle: string) => cle.split("/").pop()?.replace(/^\d+-/, "") ?? "fichier";

export type DepotAffiche = {
  id: string;
  lien: string | null;
  fichier: string | null;
  message: string | null;
  statut: "DEPOSE" | "CORRIGE";
  correction: string | null;
  // Le retour affiché vient d'un dépôt précédent (l'élève a redéposé après une correction)
  retourPrecedent: boolean;
  // Dates déjà écrites à l'heure de Paris (serveur) : pas d'écart d'affichage entre serveur et navigateur.
  date: string;
  corrigeLe: string | null;
};

const ecrire = (d: Date) => format(d, "do MMMM 'à' HH:mm", { locale: fr });

// Le dépôt le plus récent d'un élève sur un atelier (un nouveau dépôt remplace le précédent à l'écran).
export async function depotDeLEleve(userId: string, leconId: string): Promise<DepotAffiche | null> {
  const d = await prisma.depotAtelier.findFirst({
    where: { userId, leconId },
    orderBy: { createdAt: "desc" },
    select: { id: true, lien: true, fichier: true, message: true, statut: true, correction: true, createdAt: true, corrigeLe: true },
  });
  if (!d) return null;
  // Redéposé après un retour : le dernier retour reste visible, marqué comme portant sur le dépôt précédent.
  const precedent =
    d.statut === "CORRIGE"
      ? null
      : await prisma.depotAtelier.findFirst({
          where: { userId, leconId, statut: "CORRIGE" },
          orderBy: { corrigeLe: "desc" },
          select: { correction: true, corrigeLe: true },
        });
  return {
    id: d.id,
    lien: d.lien,
    fichier: d.fichier ? nomDuFichier(d.fichier) : null,
    message: d.message,
    statut: d.statut,
    correction: d.correction ?? precedent?.correction ?? null,
    retourPrecedent: d.statut !== "CORRIGE" && Boolean(precedent?.correction),
    date: ecrire(d.createdAt),
    corrigeLe: d.corrigeLe ? ecrire(d.corrigeLe) : precedent?.corrigeLe ? ecrire(precedent.corrigeLe) : null,
  };
}

// ——— Administration

// Dépôts des comptes d'aperçu des admins (lib/apercu.ts, d'avant le refus de déposer en aperçu) : jamais à corriger.
const HORS_APERCU = { user: SANS_APERCU } as const;

// Pour le compteur de la barre latérale admin
export const depotsACorriger = () => prisma.depotAtelier.count({ where: { statut: "DEPOSE", ...HORS_APERCU } });

export async function depotsAdmin(filtre: "a-corriger" | "corriges") {
  const [aCorriger, corriges, depots] = await Promise.all([
    prisma.depotAtelier.count({ where: { statut: "DEPOSE", ...HORS_APERCU } }),
    prisma.depotAtelier.count({ where: { statut: "CORRIGE", ...HORS_APERCU } }),
    prisma.depotAtelier.findMany({
      where: { statut: filtre === "a-corriger" ? "DEPOSE" : "CORRIGE", ...HORS_APERCU },
      orderBy: { createdAt: filtre === "a-corriger" ? "asc" : "desc" },
      take: 50,
      select: {
        id: true,
        lien: true,
        fichier: true,
        message: true,
        correction: true,
        createdAt: true,
        corrigeLe: true,
        user: { select: { id: true, name: true, email: true } },
        lecon: { select: { titre: true, slug: true, module: { select: { formation: { select: { titre: true, slug: true } } } } } },
      },
    }),
  ]);
  return {
    compteurs: { "a-corriger": aCorriger, corriges },
    depots: depots.map((d) => ({
      id: d.id,
      lien: d.lien,
      fichier: d.fichier ? nomDuFichier(d.fichier) : null,
      message: d.message,
      correction: d.correction,
      date: ecrire(d.createdAt),
      corrigeLe: d.corrigeLe ? ecrire(d.corrigeLe) : null,
      eleve: { id: d.user.id, nom: d.user.name, email: d.user.email },
      lecon: d.lecon.titre,
      formation: d.lecon.module.formation.titre,
      lienLecon: `/formations/${d.lecon.module.formation.slug}/${d.lecon.slug}`,
    })),
  };
}
