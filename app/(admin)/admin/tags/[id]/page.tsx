import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { prisma } from "@/lib/db";
import { exigerAdmin } from "@/lib/session";

// Ancienne adresse de la page d'un groupe d'accès (appelé « tag » jusqu'au 2026-11-01) : renvoie vers /admin/groupes/<id>.
// Depuis, « tag » désigne une étiquette, qui n'a pas de page : son identifiant ramène à la liste des tags ; un identifiant
// inconnu donne la page introuvable de l'administration.
export default function AncienneAdresseGroupe({ params }: PageProps<"/admin/tags/[id]">) {
  return (
    <Suspense>
      <Renvoi params={params} />
    </Suspense>
  );
}

async function Renvoi({ params }: Pick<PageProps<"/admin/tags/[id]">, "params">) {
  await exigerAdmin();
  const { id } = await params;
  const [groupe, etiquette] = await Promise.all([
    prisma.tag.findUnique({ where: { id }, select: { id: true } }),
    prisma.etiquette.findUnique({ where: { id }, select: { id: true } }),
  ]);
  if (groupe) return redirect(`/admin/groupes/${encodeURIComponent(groupe.id)}`);
  if (etiquette) return redirect("/admin/tags");
  return notFound();
}
