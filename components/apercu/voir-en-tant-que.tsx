"use client";

import { toast } from "@ui-sdk/react/toast";
import { Eye } from "lucide-react";
import { useState } from "react";
import { useComposantDiffere } from "@/components/composant-differe";
import { Oeil } from "@/components/icones";
import { Button } from "@/components/ui/button";
import { Dialog, DialogCloseIcon, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { echecAction } from "@/lib/action-echouee";
import { LONGUEUR_MIN } from "@/lib/recherche-bornes";
import { cn } from "@/lib/utils";

// « Voir en tant que » : sur chaque écran, pour un admin seulement, un bouton à l'œil ouvre une fenêtre où choisir un
// groupe d'accès ou chercher un élève ; l'espace élève s'ouvre alors comme le voit un membre de ce groupe, ou cet élève
// (lib/apercu.ts). Le contenu de la fenêtre est dans choix-apercu.tsx, chargé quand la souris ou le focus arrive sur le
// bouton. Le rendu ne décide de rien : chaque appelant vérifie que l'utilisateur réel est admin
// (components/apercu/voir-en-tant-que-admin.tsx), et les deux actions serveur le revérifient. Apparences : `lateral`
// (ligne du pied de la barre latérale, aux mesures des liens de l'espace), `icone` (bouton icône des barres hautes et
// de la barre de la leçon), `bande` (« Changer », dans la bande de l'aperçu).

type Apparence = "lateral" | "icone" | "bande";
const NOM = "Voir en tant que";
const importerChoix = () => import("@/components/apercu/choix-apercu").then((m) => m.Choix);

export function VoirEnTantQue({ apparence, className }: { apparence: Apparence; className?: string }) {
  const [ouvert, setOuvert] = useState(false);
  const [Choix, chargerChoix] = useComposantDiffere(importerChoix);
  const approche = () => void chargerChoix().catch(() => {});

  async function ouvrir() {
    if (!Choix) {
      try {
        await chargerChoix();
      } catch (erreur) {
        toast.error(echecAction("voir en tant que, chargement", erreur));
        return;
      }
    }
    setOuvert(true);
  }

  return (
    <Dialog open={ouvert} onOpenChange={(o) => (o ? void ouvrir() : setOuvert(false))}>
      {apparence === "lateral" ? (
        // Aux mesures de LienLateral (components/liens-navigation.tsx) : la ligne se range avec les liens du pied.
        <DialogTrigger
          onPointerEnter={approche}
          onFocus={approche}
          className={cn(
            "group anneau-dedans flex h-[30px] w-full items-center gap-2.5 rounded-md px-2 text-left text-[0.8125rem] font-medium text-ink-2 transition-colors hover:bg-survol-barre hover:text-ink active:bg-survol-barre active:text-ink active:duration-0 aria-expanded:bg-survol-barre aria-expanded:text-ink",
            className,
          )}
        >
          <span className="grid size-4 shrink-0 place-items-center text-ink-3 group-hover:text-ink-2 [&_svg]:size-4" aria-hidden="true">
            <Oeil />
          </span>
          <span className="min-w-0 flex-1 truncate">{NOM}</span>
        </DialogTrigger>
      ) : apparence === "bande" ? (
        <DialogTrigger onPointerEnter={approche} onFocus={approche} render={<Button variant="ghost" size="sm" className={className} />}>
          Changer
        </DialogTrigger>
      ) : (
        <DialogTrigger
          aria-label={NOM}
          title={NOM}
          onPointerEnter={approche}
          onFocus={approche}
          render={<Button variant="ghost" size="icon" className={cn("size-11 text-ink", className)} />}
        >
          <Eye className="size-[22px]" strokeWidth={1.75} aria-hidden="true" />
        </DialogTrigger>
      )}
      <DialogContent className="top-[max(12px,8dvh)] max-h-[min(640px,calc(100dvh-max(12px,8dvh)-12px))] w-[min(560px,calc(100%-24px))] translate-y-0 grid-rows-[auto_minmax(0,1fr)] min-[880px]:top-[14dvh]">
        {/* Titre visible (repasse du 2026-12-05) : sans lui, la fenêtre se confondait avec la recherche ⌘K, où Entrée ouvre
            une fiche et non un aperçu ; au téléphone, la feuille n'avait ni titre ni croix. */}
        <div className="flex items-center gap-2 px-4 pt-3.5 pr-14">
          <Eye className="size-4 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
          <DialogTitle className="text-sm font-semibold">{NOM}</DialogTitle>
        </div>
        <DialogDescription className="sr-only">
          Choisissez un groupe d’accès, ou tapez au moins {LONGUEUR_MIN} caractères pour chercher un élève. Flèches pour choisir, Entrée pour ouvrir l’aperçu,
          Échap pour fermer.
        </DialogDescription>
        {/* Démontée à la fermeture : la fenêtre repart de la liste des groupes à chaque ouverture. */}
        {ouvert && Choix ? <Choix /> : null}
        {/* Après le champ dans le document : le champ garde le focus d'ouverture, la croix (téléphone seulement) vient ensuite. */}
        <DialogCloseIcon className="top-2 right-2 sm:hidden" />
      </DialogContent>
    </Dialog>
  );
}
