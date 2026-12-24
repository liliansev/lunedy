import { Download, File, FileArchive, FileJson, FileSpreadsheet, FileText, FolderOpen, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { EntetePageEleve } from "@/components/eleve/entete-page-eleve";
import { EtatVide } from "@/components/etat-vide";
import { buttonVariants } from "@/components/ui/button";
import { cardVariants } from "@/components/ui/card";
import { type ModuleRessources, type RessourceEleve, ressourcesDeLEleve } from "@/lib/ressources-eleve";
import { exigerUtilisateur } from "@/lib/session";
import { INSECABLE } from "@/lib/typographie";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Ressources" };

// Ressources de l'élève : les fichiers joints à ses leçons (workflows d'exercice, PDF, modèles), rangés par formation
// puis par module (lib/ressources-eleve.ts), pour les retrouver sans rouvrir chaque leçon. Toute la ligne télécharge le
// fichier ; le nom de la leçon mène à la leçon. Les fichiers des leçons pas encore ouvertes sont seulement comptés,
// sous leur formation.

const ICONES: Record<string, LucideIcon> = {
  json: FileJson,
  zip: FileArchive,
  csv: FileSpreadsheet,
  xlsx: FileSpreadsheet,
  xls: FileSpreadsheet,
  pdf: FileText,
  doc: FileText,
  docx: FileText,
  txt: FileText,
  md: FileText,
};

const pluriel = (n: number, un: string, plusieurs: string) => `${n}${INSECABLE}${n > 1 ? plusieurs : un}`;

export default async function PageRessources() {
  const utilisateur = await exigerUtilisateur();
  // Ouverture des modules et ordre des leçons dépendent de l'heure de la requête
  await connection();
  const formations = await ressourcesDeLEleve(utilisateur);
  const total = formations.reduce((n, f) => n + f.total, 0);

  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-carte px-page py-page">
      <EntetePageEleve
        titre="Ressources"
        chapo="Les fichiers de vos leçons, au même endroit"
        meta={
          total ? (
            <>
              <span className="donnee">{total}</span> {total > 1 ? "fichiers" : "fichier"}
              {formations.length > 1 ? (
                <>
                  {" · "}
                  <span className="donnee">{formations.length}</span> formations
                </>
              ) : null}
            </>
          ) : null
        }
      />
      {formations.length ? (
        formations.map((formation) => (
          <section key={formation.slug} aria-labelledby={`ressources-${formation.slug}`} className="grid gap-3 pt-2">
            <h2 id={`ressources-${formation.slug}`} className="titre-section flex items-baseline gap-2.5">
              {formation.titre}
              {formation.total ? <span className="donnee text-sm font-normal text-ink-3">{formation.total}</span> : null}
            </h2>
            {formation.modules.length ? (
              <div className={cn(cardVariants(), "grid overflow-hidden")}>
                {formation.modules.map((module, i) => (
                  <BlocModule key={module.id} module={module} premier={i === 0} />
                ))}
              </div>
            ) : null}
            {formation.aVenir ? (
              <p className="texte-meta text-ink-3">
                {formation.aVenir > 1
                  ? `${pluriel(formation.aVenir, "fichier", "autres fichiers")} s’ouvriront avec les leçons suivantes`
                  : `${formation.total ? "Un autre fichier" : "Un fichier"} s’ouvrira avec les leçons suivantes`}
              </p>
            ) : null}
          </section>
        ))
      ) : (
        <div className={cardVariants()}>
          <EtatVide
            Icone={FolderOpen}
            titre="Aucun fichier pour l’instant"
            action={
              <Link href="/" className={buttonVariants({ variant: "outline" })}>
                Revenir à l’accueil
              </Link>
            }
          >
            Les fichiers de vos leçons viendront ici
          </EtatVide>
        </div>
      )}
    </main>
  );
}

function BlocModule({ module, premier }: { module: ModuleRessources; premier: boolean }) {
  // Un module optionnel n'a pas de numéro : « Bonus · Titre » (lib/formation.ts, numeroDuModule).
  const titre = module.numeroDansTitre ? module.titre : `${module.optionnel ? "Bonus" : `Module ${module.numero}`} · ${module.titre}`;
  return (
    <div className={cn("grid", !premier && "border-t border-line")}>
      <h3 className="texte-meta px-5 pt-3.5 pb-1 font-medium text-ink-3">{titre}</h3>
      <ul className="grid">
        {module.ressources.map((r) => (
          <LigneRessource key={`${r.leconId}/${r.nom}`} ressource={r} />
        ))}
      </ul>
    </div>
  );
}

// Lien étendu : le nom du fichier télécharge et couvre la ligne ; le lien de la leçon passe au-dessus.
function LigneRessource({ ressource: r }: { ressource: RessourceEleve }) {
  const Icone = ICONES[r.nom.split(".").pop()?.toLowerCase() ?? ""] ?? File;
  return (
    <li className="group/fichier relative grid grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-3 px-5 py-2.5 transition-colors duration-150 hover:bg-hover">
      <span className="grid size-9 place-items-center rounded-md bg-surface-2 text-ink-2" aria-hidden="true">
        <Icone className="size-[18px]" strokeWidth={1.75} />
      </span>
      <span className="grid min-w-0 gap-0.5">
        <a
          href={r.href}
          download={r.nom}
          className="anneau-dedans truncate font-semibold text-ink after:absolute after:inset-0 after:content-[''] focus-clavier:after:rounded-none"
        >
          {r.libelle}
          <span className="sr-only">, {r.type.toLowerCase()}, télécharger</span>
        </a>
        <span className="texte-meta flex min-w-0 items-baseline gap-1 text-ink-3">
          <span className="shrink-0">{r.type} ·</span>
          <Link
            href={r.leconHref}
            className="relative min-w-0 truncate underline decoration-line-strong underline-offset-2 transition-colors hover:text-ink hover:decoration-ink-3"
          >
            {r.leconTitre}
          </Link>
        </span>
      </span>
      <Download className="size-4 text-ink-3 transition-colors group-hover/fichier:text-ink" strokeWidth={1.75} aria-hidden="true" />
    </li>
  );
}
