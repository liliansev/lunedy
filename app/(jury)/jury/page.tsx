import { Gavel } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { EntetePage } from "@/components/admin/entete-page";
import { EtatVide } from "@/components/etat-vide";
import { GroupePassages } from "@/components/jury/liste-passages";
import { SqueletteMesPassages } from "@/components/jury/squelettes";
import { cardVariants } from "@/components/ui/card";
import { mesPassages, resteAFaire } from "@/lib/qualiopi/jury/mes-passages";
import { exigerJure } from "@/lib/session";
import { formaterNombre, INSECABLE } from "@/lib/typographie";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Mes passages" };

// Accueil de l'espace jury : les passages où le compte est juré, ceux du jour d'abord (dans l'ordre de passage), puis
// à venir, à noter (jours passés, grille pas encore signée par lui) et terminés. Le chapô ne parle que d'une exception
// (des grilles à finir) ; le titre suffit sinon.
export default function PageMesPassages() {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-5 px-4 py-contenu sm:px-5">
      <Suspense fallback={<SqueletteMesPassages />}>
        <MesPassages />
      </Suspense>
    </main>
  );
}

async function MesPassages() {
  const utilisateur = await exigerJure();
  await connection();
  const p = await mesPassages(utilisateur.id, new Date());
  const total = p.aujourdhui.length + p.aVenir.length + p.aNoter.length + p.termines.length;
  const aFinir = [...p.aujourdhui, ...p.aNoter].filter((x) => resteAFaire(x.etat)).length;

  return (
    <>
      <EntetePage
        titre="Mes passages"
        description={aFinir ? `${formaterNombre(aFinir)}${INSECABLE}${aFinir > 1 ? "grilles à noter ou à signer" : "grille à noter ou à signer"}` : undefined}
      />
      {total ? (
        <>
          <GroupePassages cle="aujourdhui" titre="Aujourd’hui" passages={p.aujourdhui} horaireSeul />
          <GroupePassages cle="a-venir" titre="À venir" passages={p.aVenir} />
          <GroupePassages cle="a-noter" titre="À noter" passages={p.aNoter} />
          <GroupePassages cle="termines" titre="Terminés" passages={p.termines} />
        </>
      ) : (
        <div className={cn(cardVariants(), "dark:border-line-strong")}>
          <EtatVide Icone={Gavel} titre="Aucun passage confié">
            L’organisme vous désignera juré
          </EtatVide>
        </div>
      )}
    </>
  );
}
