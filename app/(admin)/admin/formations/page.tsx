import { BookOpen } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActionsFormation } from "@/components/admin/constructeur/actions-formation";
import { BoutonNouvelleFormation } from "@/components/admin/constructeur/nouvelle-formation";
import { dateColonne } from "@/components/admin/date-colonne";
import { EntetePage } from "@/components/admin/entete-page";
import { Etat } from "@/components/etat";
import { EtatVide } from "@/components/etat-vide";
import { GroupeTags } from "@/components/tag";
import { Card, cardVariants } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listeFormationsAdmin } from "@/lib/constructeur";
import { tagsAcces } from "@/lib/eleves";
import { exigerAdmin } from "@/lib/session";
import { FINE, formaterNombre } from "@/lib/typographie";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Formations" };

type FormationListee = Awaited<ReturnType<typeof listeFormationsAdmin>>[number];

const pluriel = (n: number, mot: string) => `${mot}${n > 1 ? "s" : ""}`;

// Colonnes qui s'effacent quand la zone de contenu rétrécit : Statut et Élèves sous 960 px, « Modifiée le » sous 1 180 px.
// Les groupes d'accès prennent la place libre (deux pastilles au plus, puis « +N ») ; « Modifiée le » reste étroite.
const COL_LARGE = "hidden @min-[960px]:table-column";
const CEL_LARGE = "hidden @min-[960px]:table-cell";
const COL_DATE = "hidden @min-[1180px]:table-column";
const CEL_DATE = "hidden @min-[1180px]:table-cell";

// Page tableau : plafonnée à 1 440 px et alignée contre la barre latérale (les fiches et éditeurs restent à 1 240 px).
export default function PageFormations() {
  return (
    <main className="grid mx-auto w-full max-w-page-tableau content-start gap-6 px-4 py-contenu sm:px-5">
      <Suspense fallback={<SqueletteFormations />}>
        <Formations />
      </Suspense>
    </main>
  );
}

async function Formations() {
  await exigerAdmin();
  const [formations, tags] = await Promise.all([listeFormationsAdmin(), tagsAcces()]);
  const publiees = formations.filter((f) => f.statut === "PUBLIEE").length;

  return (
    <>
      <EntetePage
        titre="Formations"
        total={formations.length}
        unite={
          <>
            au total · <span className="donnee text-sm text-ink-2">{formaterNombre(publiees)}</span> {pluriel(publiees, "publiée")}
          </>
        }
        action={<BoutonNouvelleFormation tags={tags} />}
      />

      {formations.length ? (
        <>
          {/* À partir de 760 px de contenu, un tableau ; en dessous, une carte par formation (comme la page des groupes d'accès).
              Ni miniature de couverture ni adresse (2026-11-13) : la couverture se voit dans le constructeur, l'adresse dans
              ses Réglages ; la ligne garde le titre, l'état et ce qui compte.
              Comme le tableau des élèves, les colonnes s'effacent quand la zone rétrécit (requêtes de conteneur) :
              « Modifiée le » sous 1 180 px ; sous 960 px, le statut passe sous le titre et le nombre d'élèves dans
              le contenu, comme sur les cartes. Aucune colonne ne tombe à zéro (REGRESSION-admin-1). */}
          <div className={cn(cardVariants({ variant: "cadre" }), "hidden dark:border-line-strong @min-[760px]:flex")}>
            <Table etiquette="Formations" className="table-fixed">
              <colgroup>
                <col className="w-[36%] @min-[960px]:w-[25%]" />
                <col className={cn("w-[112px]", COL_LARGE)} />
                <col className="w-[164px]" />
                <col className={cn("w-[72px]", COL_LARGE)} />
                <col />
                <col className={cn("w-[104px]", COL_DATE)} />
                <col className="w-[52px]" />
              </colgroup>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead scope="col">Formation</TableHead>
                  <TableHead scope="col" className={CEL_LARGE}>
                    Statut
                  </TableHead>
                  <TableHead scope="col">Contenu</TableHead>
                  <TableHead scope="col" className={cn("text-right", CEL_LARGE)}>
                    Élèves
                  </TableHead>
                  <TableHead scope="col">Groupes d’accès</TableHead>
                  <TableHead scope="col" className={CEL_DATE}>
                    Modifiée le
                  </TableHead>
                  <TableHead scope="col">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {formations.map((f) => (
                  <TableRow key={f.id} className="relative">
                    <TableCell className="whitespace-normal">
                      <div className="grid min-w-0 gap-0.5">
                        {/* Toute la ligne est cliquable : le lien couvre la ligne, le menu « … » passe au-dessus. */}
                        <Link
                          href={`/admin/formations/${f.id}`}
                          className="anneau-dedans line-clamp-2 font-semibold transition-colors after:absolute after:inset-0 hover:text-accent-text"
                        >
                          {f.titre}
                        </Link>
                        <span className="@min-[960px]:hidden">
                          <EtatFormation statut={f.statut} />
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className={CEL_LARGE}>
                      <EtatFormation statut={f.statut} />
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      <Contenu f={f} eleves="etroit" />
                    </TableCell>
                    <TableCell className={cn("text-right", CEL_LARGE)}>
                      <NombreEleves f={f} />
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      <Acces f={f} />
                    </TableCell>
                    <TableCell className={cn("donnee text-xs text-ink-2", CEL_DATE)}>{dateColonne(f.updatedAt)}</TableCell>
                    <TableCell className="text-right">
                      <ActionsFormation id={f.id} titre={f.titre} supprimable={f.supprimable} className="relative z-10" />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <ul className="grid gap-3 @min-[760px]:hidden" aria-label="Formations">
            {formations.map((f) => (
              // La carte entière ouvre le constructeur (le lien du titre la couvre) ; le menu « … » passe au-dessus.
              <li key={f.id} className={cn(cardVariants({ variant: "interactive" }), "relative grid gap-3 p-3.5 dark:border-line-strong")}>
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3.5">
                  <div className="grid min-w-0 gap-1">
                    <Link href={`/admin/formations/${f.id}`} className="line-clamp-2 font-semibold after:absolute after:inset-0 after:rounded-[inherit]">
                      {f.titre}
                    </Link>
                    <EtatFormation statut={f.statut} />
                  </div>
                  <ActionsFormation id={f.id} titre={f.titre} supprimable={f.supprimable} className="relative z-10 -mt-1 -mr-1.5" />
                </div>
                <Contenu f={f} eleves="suite" />
                <Acces f={f} />
              </li>
            ))}
          </ul>
        </>
      ) : (
        <Card className="dark:border-line-strong">
          <EtatVide Icone={BookOpen} titre="Aucune formation pour l’instant" action={<BoutonNouvelleFormation tags={tags} />}>
            Créez la première formation
          </EtatVide>
        </Card>
      )}
    </>
  );
}

function EtatFormation({ statut }: { statut: FormationListee["statut"] }) {
  return statut === "PUBLIEE" ? <Etat ton="succes">Publiée</Etat> : <Etat ton="creux">Brouillon</Etat>;
}

// Élèves qui voient la formation : un accès actif à l'un de ses groupes. Une formation en brouillon n'est vue par
// personne : un tiret plutôt que « 426 », qui se lisait « 426 inscrits ».
function NombreEleves({ f }: { f: FormationListee }) {
  if (f.statut !== "PUBLIEE")
    return (
      <span className="donnee text-ink-3">
        <span aria-hidden="true">–</span>
        <span className="sr-only">Aucun, brouillon</span>
      </span>
    );
  return <span className="donnee text-ink-2">{formaterNombre(f.eleves)}</span>;
}

// Modules et leçons en mono, puis ce qui reste à préparer (vidéos) en ambre lisible. `eleves` : « suite » (cartes) à la
// suite des leçons ; « etroit » (tableau) sur sa ligne, seulement quand la colonne Élèves s'efface (sous 960 px). Une
// formation en brouillon n'a pas d'élèves qui la voient : rien n'est écrit.
function Contenu({ f, eleves }: { f: FormationListee; eleves?: "suite" | "etroit" }) {
  const nombreEleves =
    f.statut === "PUBLIEE" ? (
      <>
        <span className="donnee text-xs">{formaterNombre(f.eleves)}</span> {f.eleves > 1 ? "élèves y ont accès" : "élève y a accès"}
      </>
    ) : null;
  return (
    <span className="grid gap-0.5 text-xs text-ink-2">
      <span className="whitespace-nowrap">
        <span className="donnee text-xs">{formaterNombre(f.modules)}</span> {pluriel(f.modules, "module")} ·{" "}
        <span className="donnee text-xs">{formaterNombre(f.lecons)}</span> {pluriel(f.lecons, "leçon")}
        {eleves === "suite" && nombreEleves ? <> · {nombreEleves}</> : null}
      </span>
      {eleves === "etroit" && nombreEleves ? <span className="@min-[960px]:hidden">{nombreEleves}</span> : null}
      {f.videosAPreparer ? (
        <span className="text-warn-text">
          <span className="donnee text-xs">{formaterNombre(f.videosAPreparer)}</span> {pluriel(f.videosAPreparer, "vidéo")} à préparer
        </span>
      ) : null}
    </span>
  );
}

// Deux groupes d'accès au plus, puis « +N » qui nomme les autres : les lignes gardent la même hauteur.
function Acces({ f }: { f: FormationListee }) {
  return f.tags.length ? (
    <GroupeTags tags={f.tags.map((t) => ({ nom: t.nom, couleur: t.couleur, inactif: t.archiveLe ? "archivé" : undefined }))} />
  ) : (
    <Etat ton="attention" className="whitespace-normal">
      Aucun groupe d’accès{FINE}: invisible des élèves
    </Etat>
  );
}

function SqueletteFormations() {
  return (
    <>
      <p className="sr-only" role="status">
        Chargement des formations…
      </p>
      <div className="grid gap-2" aria-busy="true">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-56" />
      </div>
      <div className={cn(cardVariants({ variant: "cadre" }), "gap-px dark:border-line-strong")} aria-busy="true">
        <Skeleton className="h-10 rounded-none bg-surface-2" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex min-h-[60px] items-center gap-4 border-t border-line px-3.5 py-3">
            <div className="grid flex-1 gap-1.5">
              <Skeleton className="h-4 w-48" />
            </div>
            <Skeleton className="hidden h-3 w-16 @min-[760px]:block" />
            <Skeleton className="hidden h-[22px] w-32 @min-[760px]:block" />
          </div>
        ))}
      </div>
    </>
  );
}
