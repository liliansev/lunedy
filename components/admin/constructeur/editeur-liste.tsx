"use client";

import { GripVertical, Plus } from "lucide-react";
import type { ReactNode } from "react";
import { ControleOrdre } from "@/components/admin/constructeur/controle-ordre";
import { useFocusApresRendu } from "@/components/admin/constructeur/use-focus-apres-rendu";
import { Button, Textarea } from "@/components/admin/controles";
import { SortableList, SortableListHandle, SortableListItem } from "@/components/ui/sortable-list";
import { toastAnnulable } from "@/components/ui/toast";
import { identifiantCourt } from "@/lib/identifiant";

export type ElementListe = { cle: string; texte: string };

// Éditeur de liste unique de l'administration : étapes d'une check-list, étapes et vérifications d'un atelier,
// compétences d'un jalon. Une ligne par élément, numérotée en mono (repère inerte : aucune case qui aurait l'air
// cliquable), avec sa poignée (liste réordonnable : glisser, ou Espace puis flèches). Entrée crée l'élément suivant,
// Retour arrière dans une ligne vide la retire, Alt+↑ et Alt+↓ déplacent la ligne depuis son champ ; « Supprimer » par le
// contrôle de ligne commun (« Monter », « Descendre » en plus dans le menu « … » au doigt). Une suppression
// d'un élément écrit s'annonce avec « Annuler ». Les clés restent stables (une étape de check-list garde son identifiant,
// que désignent les cases cochées des élèves).
// `vide` : ce que devient la dernière ligne qu'on supprime (vidée plutôt que retirée, la liste garde une ligne).
export function EditeurListe({
  id,
  libelle,
  elements,
  changer,
  enregistrer,
  nom,
  designe,
  max,
  longueur,
  placeholder,
  annonce,
  ajouter: libelleAjout,
  pied,
}: {
  id: string;
  // Nom de la liste pour les lecteurs d'écran (« Étapes »)
  libelle: string;
  elements: ElementListe[];
  changer: (suivante: (avant: ElementListe[]) => ElementListe[]) => void;
  enregistrer: () => void;
  // « Étape 2 », « Compétence 1 » : libellé du champ ; « l’étape 2 » : l'élément désigné dans un bouton (« Monter l’étape 2 »)
  nom: (index: number) => string;
  designe: (index: number) => string;
  max: number;
  longueur: number;
  placeholder?: (index: number) => string;
  // Message de la suppression annulable (« Étape supprimée. »)
  annonce: string;
  ajouter: string;
  pied?: ReactNode;
}) {
  const focaliser = useFocusApresRendu();
  const champ = (cle: string) => `${id}-${cle}`;

  function inserer(apres: number) {
    if (elements.length >= max) return;
    const cle = identifiantCourt();
    changer((avant) => [...avant.slice(0, apres + 1), { cle, texte: "" }, ...avant.slice(apres + 1)]);
    focaliser({ id: champ(cle) });
  }

  function supprimer(index: number, { annoncer }: { annoncer: boolean }) {
    const retire = elements[index];
    if (elements.length === 1) {
      changer(() => [{ ...retire, texte: "" }]);
      focaliser({ id: champ(retire.cle) });
    } else {
      const voisin = elements[index - 1] ?? elements[index + 1];
      changer((avant) => avant.filter((e) => e.cle !== retire.cle));
      focaliser({ id: champ(voisin.cle), fin: true });
    }
    if (!annoncer) return;
    toastAnnulable(annonce, () =>
      changer((avant) => {
        if (avant.some((e) => e.cle === retire.cle && e.texte === retire.texte)) return avant;
        focaliser({ id: champ(retire.cle), fin: true, depuisNotification: true });
        const sans = avant.filter((e) => e.cle !== retire.cle || e.texte.trim());
        return [...sans.slice(0, index), retire, ...sans.slice(index)];
      }),
    );
  }

  // `depuisChamp` : déplacé par Alt+flèche, le focus reste dans le champ ; par le menu « … », il revient à son bouton.
  function deplacer(index: number, sens: -1 | 1, depuisChamp = false) {
    const cible = index + sens;
    if (cible < 0 || cible >= elements.length) return;
    const cle = elements[index].cle;
    changer((avant) => {
      const copie = [...avant];
      [copie[index], copie[cible]] = [copie[cible], copie[index]];
      return copie;
    });
    if (depuisChamp) focaliser({ id: champ(cle), fin: true });
  }

  // Ordre posé par la poignée (glisser ou clavier) : les éléments suivent leurs clés.
  function reordonner(ordre: string[]) {
    changer((avant) => ordre.map((cle) => avant.find((e) => e.cle === cle)).filter((e): e is ElementListe => e !== undefined));
  }

  const parCle = new Map(elements.map((e, i) => [e.cle, { element: e, index: i }]));

  return (
    <>
      <SortableList
        value={elements.map((e) => e.cle)}
        onValueChange={(ordre) => reordonner(ordre)}
        label={(cle) => nom(parCle.get(cle)?.index ?? 0)}
        aria-label={libelle}
        className="gap-1 px-3 py-3 sm:px-4"
      >
        {({ order }) =>
          order.map((cle) => {
            const trouve = parCle.get(cle);
            if (!trouve) return null;
            const { element: e, index: i } = trouve;
            return (
              <SortableListItem key={e.cle} value={e.cle} className="grid grid-cols-[32px_16px_minmax(0,1fr)_auto] items-start gap-x-1.5 sm:gap-x-2">
                <SortableListHandle value={e.cle} aria-label={`Déplacer ${designe(i)}`} className="mt-1 pointer-coarse:mt-0">
                  <GripVertical strokeWidth={1.75} aria-hidden="true" />
                </SortableListHandle>
                <span className="donnee pt-[11px] text-right text-xs text-ink-3" aria-hidden="true">
                  {i + 1}
                </span>
                <Textarea
                  rows={1}
                  id={champ(e.cle)}
                  maxLength={longueur}
                  value={e.texte}
                  placeholder={placeholder?.(i) ?? nom(i)}
                  aria-label={nom(i)}
                  className="resize-none"
                  onChange={(ev) => changer((avant) => avant.map((x) => (x.cle === e.cle ? { ...x, texte: ev.target.value.replace(/\n/g, " ") } : x)))}
                  onBlur={enregistrer}
                  onKeyDown={(ev) => {
                    if (ev.altKey && (ev.key === "ArrowUp" || ev.key === "ArrowDown")) {
                      ev.preventDefault();
                      deplacer(i, ev.key === "ArrowUp" ? -1 : 1, true);
                    } else if (ev.key === "Enter" && !ev.nativeEvent.isComposing) {
                      ev.preventDefault();
                      inserer(i);
                    } else if (ev.key === "Backspace" && !ev.repeat && e.texte === "" && elements.length > 1) {
                      // Pas sur une touche maintenue : effacer le texte ne doit pas emporter la ligne.
                      ev.preventDefault();
                      supprimer(i, { annoncer: false });
                    }
                  }}
                />
                <div className="flex items-center pt-0.5 pointer-coarse:pt-0">
                  <ControleOrdre
                    nom={designe(i)}
                    premier={i === 0}
                    dernier={i === elements.length - 1}
                    onMonter={() => deplacer(i, -1)}
                    onDescendre={() => deplacer(i, 1)}
                    onSupprimer={() => supprimer(i, { annoncer: e.texte.trim() !== "" })}
                    supprimerDesactive={elements.length === 1 && e.texte === ""}
                  />
                </div>
              </SortableListItem>
            );
          })
        }
      </SortableList>

      <footer className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line bg-surface-2 px-3 py-2.5">
        <Button id={`ajouter-${id}`} type="button" variant="outline" size="sm" disabled={elements.length >= max} onClick={() => inserer(elements.length - 1)}>
          <Plus strokeWidth={1.75} aria-hidden="true" />
          {libelleAjout}
        </Button>
        {pied}
      </footer>
    </>
  );
}
