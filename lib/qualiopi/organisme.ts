import "server-only";
import { prisma } from "@/lib/db";
import { type FenetreEmargement, lireFenetre } from "@/lib/qualiopi/emargement-regles";
import { type Organisme, organismeSchema } from "@/lib/validations/qualiopi";

// Identité de l'organisme de formation et textes remis aux stagiaires (Reglages : organisme, livretMd, reglementMd,
// indicateursPublics, emargement), lus sans cache : ils servent aux documents produits à la demande et aux actions.

export const ORGANISME_VIDE: Organisme = { raisonSociale: "" };

export type ReglagesQualiopi = {
  organisme: Organisme;
  livretMd: string | null;
  reglementMd: string | null;
  indicateursPublics: boolean;
  // Fenêtre de signature des créneaux d'émargement
  fenetre: FenetreEmargement;
};

export async function lireReglagesQualiopi(): Promise<ReglagesQualiopi> {
  const r = await prisma.reglages.findUnique({
    where: { id: "unique" },
    select: { organisme: true, livretMd: true, reglementMd: true, indicateursPublics: true, emargement: true },
  });
  const organisme = organismeSchema.safeParse(r?.organisme ?? {});
  return {
    organisme: organisme.success ? organisme.data : ORGANISME_VIDE,
    livretMd: r?.livretMd || null,
    reglementMd: r?.reglementMd || null,
    indicateursPublics: r?.indicateursPublics ?? false,
    fenetre: lireFenetre(r?.emargement),
  };
}

export async function lireFenetreEmargement(): Promise<FenetreEmargement> {
  const r = await prisma.reglages.findUnique({ where: { id: "unique" }, select: { emargement: true } });
  return lireFenetre(r?.emargement);
}

// Ce qui manque à l'identité de l'organisme pour produire un certificat de réalisation conforme au modèle du ministère
export function manquesOrganisme(o: Organisme): string[] {
  const manques: string[] = [];
  if (!o.raisonSociale) manques.push("raison sociale");
  if (!o.nda) manques.push("numéro de déclaration d’activité");
  if (!o.representantNom) manques.push("représentant légal");
  if (!o.ville) manques.push("ville");
  return manques;
}
