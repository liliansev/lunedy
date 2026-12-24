import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/admin/controles";
import { SquelettePassage } from "@/components/jury/squelettes";
import { cn } from "@/lib/utils";

// Pendant la navigation vers un passage : le lien de retour (statique) et le squelette de la page, aux mêmes mesures.
export default function ChargementPassageJury() {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-5 px-4 py-contenu sm:px-5">
      <Link href="/jury" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ml-3 w-fit")}>
        <ArrowLeft data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
        Mes passages
      </Link>
      <SquelettePassage />
    </main>
  );
}
