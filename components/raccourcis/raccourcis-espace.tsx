"use client";

import { Keyboard } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { type EntreeAide, GROUPES, raccourcisDeLAide, useRaccourci } from "@/components/raccourcis/registre";
import { Touches } from "@/components/raccourcis/avec-raccourci";
import { Dialog, DialogBody, DialogCloseIcon, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { RaccourciNavigation } from "@/lib/raccourcis-navigation";
import { FINE } from "@/lib/typographie";

// Raccourcis communs d'un espace (élève, leçon, administration), montés une fois par layout : l'aide « ? », la
// recherche ⌘K (liée par la palette de l'espace, listée ici) et la navigation « G puis … ».
export function RaccourcisEspace({ navigation }: { navigation: RaccourciNavigation[] }) {
  return (
    <>
      <RaccourciListe touches="mod+k" description="Rechercher" groupe="Général" />
      <AideRaccourcis />
      {navigation.map((lien) => (
        <RaccourciLien key={lien.href} {...lien} groupe="Aller à" />
      ))}
    </>
  );
}

function RaccourciListe({ touches, description, groupe }: { touches: string; description: string; groupe: string }) {
  useRaccourci(touches, null, { description, groupe });
  return null;
}

// Un raccourci qui mène à une adresse ; `avant` : juste avant d'y aller (lancer la vidéo de la leçon d'arrivée…).
export function RaccourciLien({
  touches,
  href,
  libelle,
  groupe,
  dansLecteur = false,
  avant,
}: RaccourciNavigation & { groupe: string; dansLecteur?: boolean; avant?: () => void }) {
  const router = useRouter();
  useRaccourci(
    touches,
    () => {
      avant?.();
      router.push(href);
    },
    { description: libelle, groupe, dansLecteur },
  );
  return null;
}

// Ouverture de l'aide depuis un menu (« Raccourcis clavier » du menu du compte), comme la touche ?.
const EVENEMENT_AIDE = "lms:aide-raccourcis";
export function ouvrirAideRaccourcis() {
  window.dispatchEvent(new Event(EVENEMENT_AIDE));
}

// Aide « ? » : les raccourcis de la page, par groupe, relevés à l'ouverture (une fenêtre ouverte tait ceux de la page).
// La touche ? ne l'ouvre pas quand le focus est dans le lecteur vidéo, dont la touche ? ouvre sa propre aide ; elle le
// signale quand la page en a un.
function AideRaccourcis() {
  const [ouvert, setOuvert] = useState(false);
  const [entrees, setEntrees] = useState<EntreeAide[]>([]);
  const [avecLecteur, setAvecLecteur] = useState(false);
  const ouvrir = () => {
    setEntrees(raccourcisDeLAide());
    setAvecLecteur(document.querySelector("main video[data-lecteur]") !== null);
    setOuvert(true);
  };
  useRaccourci("?", ouvrir, { description: "Raccourcis clavier", groupe: "Général" });
  useEffect(() => {
    window.addEventListener(EVENEMENT_AIDE, ouvrir);
    return () => window.removeEventListener(EVENEMENT_AIDE, ouvrir);
  });

  return (
    <Dialog open={ouvert} onOpenChange={setOuvert}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Keyboard className="size-[18px] text-ink-3" strokeWidth={1.75} aria-hidden="true" />
            Raccourcis clavier
          </DialogTitle>
          <DialogDescription>Hors des champs de saisie</DialogDescription>
        </DialogHeader>
        <DialogCloseIcon />
        <DialogBody className="grid gap-5 pb-2">
          {grouper(entrees).map(([groupe, raccourcis]) => (
            <section key={groupe} aria-label={groupe} className="grid gap-2">
              <h3 className="surtitre">{groupe}</h3>
              <dl className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 text-sm">
                {raccourcis.map((r) => (
                  <div key={`${r.touches}:${r.description}`} className="contents">
                    <dt className="text-ink-2">{r.description}</dt>
                    <dd className="justify-self-end">
                      <Touches touches={r.touches} liste />
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
          {avecLecteur ? (
            <p className="texte-meta flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-line pt-4 text-ink-3">
              Le lecteur vidéo a les siens, quand il a le focus{FINE}:
              <Touches touches="?" liste />
            </p>
          ) : null}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

function grouper(entrees: readonly EntreeAide[]) {
  const parGroupe = new Map<string, EntreeAide[]>();
  for (const e of entrees) parGroupe.set(e.groupe, [...(parGroupe.get(e.groupe) ?? []), e]);
  const rang = (g: string) => (GROUPES.includes(g) ? GROUPES.indexOf(g) : GROUPES.length);
  return [...parGroupe.entries()].sort(([a], [b]) => rang(a) - rang(b));
}
