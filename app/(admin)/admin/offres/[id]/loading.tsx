import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { SqueletteOffre } from "@/components/admin/offres/squelettes";

// Pendant la navigation vers une offre : le retour à la liste tout de suite, puis le squelette de la page.
export default function ChargementOffre() {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-5 px-4 py-contenu sm:px-5">
      <Link href="/admin/offres" className="cible-tactile relative inline-flex w-fit items-center gap-2 text-sm text-ink-2 transition-colors hover:text-ink">
        <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
        Offres
      </Link>
      <SqueletteOffre />
    </main>
  );
}
