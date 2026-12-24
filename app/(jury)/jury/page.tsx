import { Gavel } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { EntetePage } from "@/components/admin/entete-page";
import { EtatVide } from "@/components/etat-vide";
import { GroupePassages, PassageAFaire } from "@/components/jury/liste-passages";
import { SqueletteMesPassages } from "@/components/jury/squelettes";
import { cardVariants } from "@/components/ui/card";
import { mesPassages, resteAFaire } from "@/lib/qualiopi/jury/mes-passages";
import { exigerJure } from "@/lib/session";
import { formaterNombre, INSECABLE } from "@/lib/typographie";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Mes passages" };

// Accueil de l'espace jury : les passages où le compte est juré, ceux du jour d'abord (dans l'ordre de passage), puis
// à noter (jours passés, grille pas encore signée par lui), à venir et terminés. Le chapô ne parle que d'une exception
// (des grilles à finir) ; le titre suffit sinon. La première grille qui attend ce juré est portée en tête, sur la
// couverture ; les passages terminés sont repliés dès qu'il y a autre chose à voir.
export default function PageMesPassages() {
  return (
    <main className="mx-auto grid w-full max-w-page-fiche grid-cols-1 content-start gap-5 px-4 py-contenu sm:px-5">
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
  const suivant = p.aujourdhui.find((x) => resteAFaire(x.etat)) ?? p.aNoter[0];

  // Celui que porte la couverture ne se répète pas dessous
  const autres = (liste: typeof p.aNoter) => liste.filter((x) => x !== suivant);

  return (
    <>
      <EntetePage
        titre="Mes passages"
        description={aFinir ? `${formaterNombre(aFinir)}${INSECABLE}${aFinir > 1 ? "grilles à noter ou à signer" : "grille à noter ou à signer"}` : undefined}
      />
      {total ? (
        <>
          {suivant ? <PassageAFaire p={suivant} aujourdhui={p.aujourdhui.includes(suivant)} /> : null}
          <GroupePassages cle="aujourdhui" titre="Aujourd’hui" passages={autres(p.aujourdhui)} horaireSeul />
          <GroupePassages cle="a-noter" titre="À noter" passages={autres(p.aNoter)} />
          <GroupePassages cle="a-venir" titre="À venir" passages={p.aVenir} />
          <GroupePassages cle="termines" titre="Terminés" passages={p.termines} replie={p.termines.length < total} />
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
