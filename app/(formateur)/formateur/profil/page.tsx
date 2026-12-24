import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { EntetePage } from "@/components/admin/entete-page";
import { ProfilIntervenant } from "@/components/admin/equipe/fiche-intervenant";
import { jourAvecAnnee } from "@/components/admin/qualiopi/sessions/format";
import { SqueletteMonProfil } from "@/components/formateur/squelettes";
import { Card } from "@/components/ui/card";
import { prisma } from "@/lib/db";
import { exigerFormateur } from "@/lib/session";
import { enregistrerMonProfil } from "./actions";

export const metadata: Metadata = { title: "Mon profil" };

// Profil de compétences de l'intervenant connecté (indicateur 21), rempli par lui-même : les mêmes champs que la fiche
// admin /admin/equipe/[id], qui le relit. Statut dans l'organisme, évaluations et développement restent à l'administration.
export default function PageMonProfil() {
  return (
    <main className="grid mx-auto w-full max-w-page-formulaire content-start gap-5 px-4 py-contenu sm:px-5">
      <Suspense fallback={<SqueletteMonProfil />}>
        <MonProfil />
      </Suspense>
    </main>
  );
}

async function MonProfil() {
  const utilisateur = await exigerFormateur();
  await connection();
  const p = await prisma.profilIntervenant.findUnique({
    where: { userId: utilisateur.id },
    select: { domaines: true, diplomes: true, experience: true, formation: true, lienCv: true, updatedAt: true },
  });

  return (
    <>
      <EntetePage titre="Mon profil" description={p ? `Mis à jour le ${jourAvecAnnee(p.updatedAt)}` : "Vos compétences, lues par l’auditeur Qualiopi"} />
      <Card variant="cadre" className="gap-0 overflow-clip py-0 dark:border-line-strong">
        <ProfilIntervenant
          userId={utilisateur.id}
          enregistrer={enregistrerMonProfil}
          profil={{
            domaines: p?.domaines ?? "",
            diplomes: p?.diplomes ?? "",
            experience: p?.experience ?? "",
            formation: p?.formation ?? "",
            lienCv: p?.lienCv ?? "",
          }}
        />
      </Card>
    </>
  );
}
