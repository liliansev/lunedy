import { HAUTEUR_TITRE_PAGE } from "@/components/eleve/gabarit";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// Même gabarit que la page : retour vers l’aide, titre et chapô, carte du formulaire (session, objet, description, bouton).
export default function ChargementReclamation() {
  return (
    <main className="grid mx-auto w-full max-w-page-formulaire content-start gap-carte px-page py-page" aria-busy="true">
      <p className="sr-only" role="status">
        Chargement…
      </p>
      <Skeleton className="h-8 w-20 rounded-full" />
      <div className="grid gap-2">
        <Skeleton className={cn(HAUTEUR_TITRE_PAGE, "w-[min(100%,360px)]")} />
        <Skeleton className="h-5 w-[min(100%,320px)]" />
      </div>
      <Card className="gap-4 px-5 py-5 sm:px-6" aria-hidden="true">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-10 w-52 rounded-full" />
      </Card>
    </main>
  );
}
