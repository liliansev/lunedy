import { ListChecks } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { EntetePage } from "@/components/admin/entete-page";
import { ListeGrilles } from "@/components/admin/qualiopi/jury/liste-grilles";
import { BoutonNouvelleGrille } from "@/components/admin/qualiopi/jury/nouvelle-grille";
import { SqueletteGrilles } from "@/components/admin/qualiopi/jury/squelettes-grilles";
import { ControleSegmente } from "@/components/controle-segmente";
import { EtatVide } from "@/components/etat-vide";
import { Card } from "@/components/ui/card";
import { listeGrilles } from "@/lib/qualiopi/jury/grilles";
import { exigerAdmin } from "@/lib/session";
import { formaterNombre } from "@/lib/typographie";
import { premier } from "@/lib/validations/eleves";

export const metadata: Metadata = { title: "Grilles d’évaluation" };

type Recherche = Promise<Record<string, string | string[] | undefined>>;

// Grilles d'évaluation des épreuves de certification (pack Qualiopi, jury) : les grilles réutilisables, la plus
// récemment modifiée d'abord, onglets « Actives » / « Archivées » dès qu'une grille est archivée (?vue=archivees).
// « Nouvelle grille » crée la grille, avec ou sans tableau collé depuis un tableur ; chaque ligne mène à l'éditeur.
export default function PageGrilles({ searchParams }: { searchParams: Recherche }) {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-5 px-4 py-contenu sm:px-5">
      <Suspense fallback={<SqueletteGrilles />}>
        <Grilles searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Grilles({ searchParams }: { searchParams: Recherche }) {
  await exigerAdmin();
  await connection();
  const [toutes, recherche] = await Promise.all([listeGrilles(), searchParams]);
  const archivees = toutes.filter((g) => g.archivee);
  const vue = premier(recherche.vue) === "archivees" ? "archivees" : "actives";
  const grilles = vue === "archivees" ? archivees : toutes.filter((g) => !g.archivee);
  // Aucune grille : le seul bouton est celui de l'état vide (pas de doublon dans l'en-tête)
  const aucune = toutes.length === 0;

  return (
    <>
      <EntetePage
        dansOnglet
        titre="Grilles d’évaluation"
        description="Pour noter les épreuves de certification"
        total={grilles.length}
        action={aucune ? undefined : <BoutonNouvelleGrille />}
        filtres={
          archivees.length || vue === "archivees" ? (
            <ControleSegmente
              etiquette="Grilles à afficher"
              intitule="Grilles"
              actif={vue}
              elements={[
                { valeur: "actives", libelle: "Actives", compteur: formaterNombre(toutes.length - archivees.length), href: "/admin/grilles" },
                { valeur: "archivees", libelle: "Archivées", compteur: formaterNombre(archivees.length), href: "/admin/grilles?vue=archivees" },
              ]}
            />
          ) : undefined
        }
      />

      <Card variant="cadre" className="gap-0 py-0 dark:border-line-strong">
        {grilles.length ? (
          <ListeGrilles
            grilles={grilles.map((g) => ({
              id: g.id,
              titre: g.titre,
              certification: g.bloc ? `${g.certification} · ${g.bloc}` : g.certification,
              criteres: g.criteres,
              epreuves: g.epreuves,
              archivee: g.archivee,
            }))}
          />
        ) : aucune ? (
          <EtatVide Icone={ListChecks} titre="Aucune grille pour l’instant" action={<BoutonNouvelleGrille entete={false} />}>
            Collez-la depuis votre tableur
          </EtatVide>
        ) : (
          <EtatVide Icone={ListChecks} titre={vue === "archivees" ? "Aucune grille archivée" : "Aucune grille active"}>
            {vue === "archivees" ? "Archiver une grille la retire des choix" : "Toutes vos grilles sont archivées"}
          </EtatVide>
        )}
      </Card>
    </>
  );
}
