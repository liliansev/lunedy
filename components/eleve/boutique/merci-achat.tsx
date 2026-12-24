import { ArrowRight, ExternalLink } from "lucide-react";
import Link from "next/link";
import { ContenuMarkdown } from "@/components/lecon/contenu-markdown";
import { buttonVariants } from "@/components/ui/button";
import type { MerciOffre } from "@/lib/merci";
import { cn } from "@/lib/utils";

// Après l'achat (page de bienvenue) : le message de remerciement de l'offre, rendu comme une leçon, et son bouton. Une
// adresse https:// s'ouvre dans un nouvel onglet ; un chemin du site reste dans l'onglet. `principal` : le bouton est
// l'action principale de la carte (rien d'autre à proposer avant lui).
export function MerciAchat({ merci, principal = false, className }: { merci: MerciOffre; principal?: boolean; className?: string }) {
  const { bouton } = merci;
  // {{prenom}}, remplacé dans l'e-mail (emails/fin.ts), s'efface ici avec l'espace qui le précède.
  const message = merci.message?.replace(/[ \t]*\{\{\s*prenom\s*\}\}/gi, "") ?? null;
  const classe = buttonVariants({ variant: principal ? "default" : "outline", size: "lg", className: "w-full justify-between" });
  return (
    <div className={cn("grid gap-4", className)}>
      {message ? (
        <div className="text-pretty [&_h2:first-child]:mt-0 [&_p:first-child]:mt-0">
          <ContenuMarkdown source={message} />
        </div>
      ) : null}
      {bouton ? (
        bouton.externe ? (
          <a href={bouton.url} target="_blank" rel="noopener noreferrer" className={classe}>
            <span className="min-w-0 truncate">{bouton.libelle}</span>
            <ExternalLink data-icon="inline-end" strokeWidth={1.75} aria-hidden="true" />
            <span className="sr-only">(nouvel onglet)</span>
          </a>
        ) : (
          <Link href={bouton.url} className={classe}>
            <span className="min-w-0 truncate">{bouton.libelle}</span>
            <ArrowRight data-icon="inline-end" strokeWidth={1.75} aria-hidden="true" />
          </Link>
        )
      ) : null}
    </div>
  );
}
