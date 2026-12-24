import { FileCheck } from "lucide-react";
import Link from "next/link";
import { texteTerminee } from "@/components/eleve/etat-acces";
import { PastilleFormation } from "@/components/eleve/pastille-formation";
import { buttonVariants } from "@/components/ui/button";
import { cardVariants } from "@/components/ui/card";
import type { FormationEleve } from "@/lib/catalogue";
import { cn } from "@/lib/utils";

// « Votre attestation de fin est prête » : quand l'élève a terminé une formation et n'en a pas encore édité
// l'attestation de fin, l'accueil la lui propose, une fois, sous la carte « Reprendre ». Elle disparaît dès
// l'attestation éditée (lib/documents-eleve.ts, finsSansAttestation). Un voile de l'accent venu de la gauche marque le
// moment ; le bouton plein, à l'encre, est la seule action.
export function CarteAttestationPrete({ formations }: { formations: Pick<FormationEleve, "id" | "titre" | "motTitre" | "couleur" | "termineeLe">[] }) {
  const [premiere] = formations;
  if (!premiere) return null;
  const plusieurs = formations.length > 1;
  return (
    <section
      aria-labelledby="titre-attestation-prete"
      className={cn(
        cardVariants(),
        "relative grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3 overflow-hidden px-5 py-4 @min-[620px]:grid-cols-[auto_minmax(0,1fr)_auto]",
      )}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(100deg,var(--marque-voile),transparent_55%)] dark:opacity-70"
      />
      {plusieurs ? (
        <span
          aria-hidden="true"
          className="relative grid size-9 place-items-center rounded-tuile bg-marque-voile text-marque-texte ring-1 ring-marque-trait/25 ring-inset"
        >
          <FileCheck className="size-[18px]" strokeWidth={1.75} />
        </span>
      ) : (
        <PastilleFormation titre={premiere.titre} motTitre={premiere.motTitre} couleur={premiere.couleur} terminee className="relative" />
      )}
      <div className="relative grid min-w-0 gap-0.5">
        <h2 id="titre-attestation-prete" className="titre-carte text-pretty text-ink">
          {plusieurs ? `${formations.length} attestations de fin sont prêtes` : "Votre attestation de fin est prête"}
        </h2>
        <p className="texte-meta truncate text-ink-3">
          {plusieurs ? formations.map((f) => f.titre).join(", ") : `${premiere.titre} · ${texteTerminee(premiere.termineeLe)}`}
        </p>
      </div>
      <Link
        href="/compte/attestations"
        className={cn(buttonVariants({ size: "sm" }), "relative col-start-2 justify-self-start @min-[620px]:col-start-auto @min-[620px]:justify-self-end")}
      >
        Obtenir mon attestation
      </Link>
    </section>
  );
}
