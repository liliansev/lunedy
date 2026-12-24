import { ChevronDown, Mail, MessageSquareWarning } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { LienContact, SiContact } from "@/components/contact";
import { aideParDefaut } from "@/components/eleve/aide/aide-par-defaut";
import { EntetePageEleve } from "@/components/eleve/entete-page-eleve";
import { FormulaireSuggestion } from "@/components/eleve/aide/formulaire-suggestion";
import { ContenuMarkdown } from "@/components/lecon/contenu-markdown";
import { Card, cardVariants } from "@/components/ui/card";
import { espacesDeLAccueil } from "@/lib/espace-offre";
import { lireFonctions } from "@/lib/fonctions";
import { lireReglages } from "@/lib/reglages";
import { exigerUtilisateur } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Aide" };

// Page d'aide (ouverte depuis « Aide » dans la barre latérale) : le texte réglé dans /admin/reglages (à défaut,
// components/eleve/aide/aide-par-defaut.ts), rendu comme une leçon, posé sur le papier (ses titres sont des titres de
// section, comme « Proposer un sujet de vidéo » : un seul modèle, titre hors carte) ; à côté dès 900 px de contenu,
// l'adresse de contact (la seule de la page), qui passe en tête au téléphone ; puis « Proposer un sujet de vidéo » et son formulaire dans une carte.
// Les liens de la barre (Discord, WhatsApp) ne se répètent plus ici : la barre latérale et le tiroir les donnent
// (2026-11-13). Le texte par défaut ne parle de l'espace de participant qu'à un élève qui en a un. Pas de chapô ni de
// phrase sous les titres : le titre suffit, l'aide du champ dit quoi proposer.
export default async function PageAide() {
  const utilisateur = await exigerUtilisateur();
  const [reglages, fonctions, espaces] = await Promise.all([
    lireReglages(),
    lireFonctions(),
    // En cas d'échec, le texte complet (la section de l'espace en plus) plutôt qu'une page qui ne s'affiche pas.
    espacesDeLAccueil(utilisateur.id).catch((erreur: unknown) => {
      console.error("[aide] espaces non lus", erreur);
      return null;
    }),
  ]);

  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-carte px-page py-page">
      <EntetePageEleve titre="Aide" />

      {/* Dès 900 px de contenu : le texte puis le formulaire à gauche, le contact à droite. Avant : le texte, le contact,
          puis le formulaire. */}
      <div className="grid items-start gap-carte @min-[900px]:grid-cols-[minmax(0,1fr)_minmax(0,19rem)]">
        <div className="min-w-0 [&_h2:first-child]:mt-0 @max-[899px]:order-2 @min-[900px]:col-start-1 @min-[900px]:row-start-1">
          <ContenuMarkdown source={reglages.aideMd ?? aideParDefaut(undefined, { espace: espaces === null || espaces.length > 0, lives: fonctions.lives })} />
        </div>

        <aside
          aria-label="Contact"
          className="grid gap-3 @max-[899px]:order-1 @min-[560px]:@max-[899px]:grid-cols-2 @min-[900px]:col-start-2 @min-[900px]:row-span-2 @min-[900px]:row-start-1"
        >
          <SiContact>
            <Card className="gap-2 px-5 py-4">
              <h2 className="titre-carte">Nous écrire</h2>
              <p className="texte-meta text-pretty text-ink-3">Accès, facture ou compte</p>
              <LienContact className="lien relative cible-tactile mt-1 inline-flex items-center gap-2 justify-self-start font-semibold [overflow-wrap:anywhere] text-ink">
                <Mail className="size-4 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
                {reglages.contact}
              </LienContact>
            </Card>
          </SiContact>
          {/* Réclamation ou difficulté pendant la formation (indicateur 31 de Qualiopi, /reclamation), quand Qualiopi est
              allumé dans les réglages (Fonctions) */}
          {fonctions.qualiopi ? (
            <Card className="gap-2 px-5 py-4">
              <h2 className="titre-carte">Un souci pendant la formation</h2>
              <p className="texte-meta text-pretty text-ink-3">Une réclamation, une difficulté</p>
              <Link href="/reclamation" className="cible-tactile lien relative mt-1 inline-flex items-center gap-2 justify-self-start font-semibold text-ink">
                <MessageSquareWarning className="size-4 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
                Signaler une difficulté
              </Link>
            </Card>
          ) : null}
        </aside>

        <details className={cn(cardVariants(), "group/sujet block p-0 @max-[899px]:order-3 @min-[900px]:col-start-1 @min-[900px]:row-start-2")}>
          <summary className="anneau-dedans flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-[inherit] px-4 py-2 hover:bg-hover sm:px-5 [&::-webkit-details-marker]:hidden">
            <h2 className="titre-carte min-w-0 flex-1">Proposer un sujet de vidéo</h2>
            <ChevronDown
              className="size-4 flex-none text-ink-3 transition-transform duration-150 group-open/sujet:rotate-180"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </summary>
          <div className="border-t border-line p-4 sm:p-5">
            <FormulaireSuggestion />
          </div>
        </details>
      </div>
    </main>
  );
}
