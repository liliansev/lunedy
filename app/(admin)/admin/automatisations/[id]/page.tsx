import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FournisseurEtiquettes } from "@/components/admin/selecteur-etiquettes";
import { EditeurWorkflow } from "@/components/admin/workflow/editeur";
import type { Passage } from "@/components/admin/workflow/disposition";
import { Skeleton } from "@/components/ui/skeleton";
import { choixAutomatisations, lireWorkflow, nomAutomatisation } from "@/lib/automatisations-admin";
import { prisma } from "@/lib/db";
import { etiquettesChoix } from "@/lib/etiquettes";
import { exigerAdmin, utilisateurCourant } from "@/lib/session";

// Titre de l'onglet au nom de l'automatisation ; inconnue : la page introuvable dédiée (not-found.tsx). Un visiteur qui
// n'est pas admin n'apprend rien.
export async function generateMetadata({ params }: PageProps<"/admin/automatisations/[id]">): Promise<Metadata> {
  const utilisateur = await utilisateurCourant();
  if (utilisateur?.role !== "ADMIN") return { title: "Automatisation" };
  const nom = await nomAutomatisation((await params).id);
  if (!nom) notFound();
  return { title: `${nom} · Automatisation` };
}

// Toile d'une automatisation : déclencheur, audience et étapes, panneau du bloc choisi, exécutions (components/admin/workflow).
export default function PageWorkflow({ params }: PageProps<"/admin/automatisations/[id]">) {
  return (
    <Suspense fallback={<SqueletteToile />}>
      <Workflow params={params} />
    </Suspense>
  );
}

async function Workflow({ params }: Pick<PageProps<"/admin/automatisations/[id]">, "params">) {
  await exigerAdmin();
  const { id } = await params;
  const [workflow, choix, etiquettes, passages] = await Promise.all([lireWorkflow(id), choixAutomatisations(), etiquettesChoix(), passagesWorkflow(id)]);
  if (!workflow) notFound();
  return (
    <FournisseurEtiquettes etiquettes={etiquettes}>
      <EditeurWorkflow workflow={workflow} choix={choix} passages={passages} />
    </FournisseurEtiquettes>
  );
}

// Où en sont les exécutions, étape par étape : une lecture groupée par étape atteinte et statut, sur l'index
// (automatisationId, createdAt), au coût du compte par statut que fait déjà lireWorkflow. La toile en tire le chemin déjà
// parcouru (en jaune) et les membres en route sur chaque bloc. Une exécution arrêtée avant sa première étape, ou dont
// l'étape a été supprimée, n'a pas d'étape : elle ne compte pas.
// À rapatrier dans lireWorkflow (lib/automatisations-admin.ts), à la place de son groupBy par statut.
async function passagesWorkflow(id: string): Promise<Passage[]> {
  const lignes = await prisma.executionAutomatisation.groupBy({
    by: ["etapeId", "statut"],
    where: { automatisationId: id, etapeId: { not: null } },
    _count: { _all: true },
  });
  return lignes.flatMap((l) => (l.etapeId ? [{ etapeId: l.etapeId, statut: l.statut, n: l._count._all }] : []));
}

// Même cadre que l'éditeur (barre, onglets, toile sur la scène) : rien ne bouge à l'arrivée du workflow, pas de papier qui
// vire au noir
function SqueletteToile() {
  return (
    <main className="flex h-[calc(100dvh-60px)] min-h-[480px] flex-col min-[880px]:h-panneau" aria-busy="true">
      <p className="sr-only" role="status">
        Chargement de l’automatisation…
      </p>
      <div className="flex items-center justify-between gap-4 border-b border-line bg-surface px-4 py-3 sm:px-5">
        <Skeleton className="h-6 w-72 max-w-[60%]" />
        <Skeleton className="h-[22px] w-[38px] rounded-full" />
      </div>
      <div className="flex h-[46px] items-end gap-3 border-b border-line bg-surface px-4 sm:px-5">
        <Skeleton className="mb-3 h-4 w-20" />
        <Skeleton className="mb-3 h-4 w-24" />
      </div>
      <div className="trame-canevas dark flex min-h-0 flex-1 flex-col items-center gap-14 pt-8">
        <Skeleton className="h-[92px] w-[292px] rounded-lg" />
        <Skeleton className="h-[72px] w-[292px] rounded-lg" />
        <Skeleton className="h-[72px] w-[292px] rounded-lg" />
      </div>
    </main>
  );
}
