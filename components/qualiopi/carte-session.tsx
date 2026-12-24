import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Etat } from "@/components/etat";
import { ProchaineEtape } from "@/components/qualiopi/etapes-parcours";
import { metaSession, STATUTS } from "@/components/qualiopi/textes-parcours";
import type { ParcoursInscription } from "@/lib/qualiopi/parcours";
import { typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Carte de la session sur la page d'une formation (élève inscrit à une session de cette formation) : la session, son
// état, la prochaine étape du parcours en un bouton (sauf « Continuer la formation » : la page y est déjà), et le lien
// vers tout le parcours. Au téléphone, une ligne et un lien : la session ne repousse pas le programme.
export function CarteSession({ parcours, className }: { parcours: ParcoursInscription; className?: string }) {
  const statut = STATUTS[parcours.statut];
  const horsFormation = parcours.prochaine && parcours.prochaine.cle !== "formation";
  return (
    <section
      aria-labelledby="titre-session"
      className={cn(
        "grid gap-x-4 gap-y-2.5 rounded-panneau border border-line bg-card px-4 py-3 @min-[640px]:grid-cols-[minmax(0,1fr)_auto] @min-[640px]:items-center",
        className,
      )}
    >
      <div className="grid min-w-0 gap-0.5">
        <h2 id="titre-session" className="surtitre @max-[639px]:sr-only">
          Votre session
        </h2>
        <p className="text-[0.9375rem] leading-snug font-semibold text-ink">{typographie(parcours.session.nom)}</p>
        <p className="texte-meta flex flex-wrap items-center gap-x-3 gap-y-1 text-ink-3">
          <span className="@max-[639px]:hidden">{metaSession(parcours.session)}</span>
          <Etat ton={statut.ton}>{statut.texte}</Etat>
          {/* Sans étape à proposer, le lien tient sur la même ligne : la carte garde deux lignes */}
          {horsFormation ? null : <LienParcours className="ml-auto @min-[640px]:hidden" />}
        </p>
      </div>
      <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-2", !horsFormation && "@max-[639px]:hidden")}>
        {horsFormation ? <ProchaineEtape parcours={parcours} /> : null}
        <LienParcours />
      </div>
    </section>
  );
}

function LienParcours({ className }: { className?: string }) {
  return (
    <Link href="/parcours" className={cn("lien texte-meta relative inline-flex items-center gap-1 font-semibold text-ink cible-tactile", className)}>
      Mon parcours
      <ArrowRight className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
    </Link>
  );
}
