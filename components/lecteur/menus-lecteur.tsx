"use client";

import { Bookmark, Keyboard, X } from "lucide-react";
import { Fragment, useEffect, useRef, useState, type ReactElement, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Menu, MenuContent, MenuGroupLabel, MenuRadioGroup, MenuRadioItem, MenuTrigger } from "@/components/ui/menu";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Kbd } from "@/components/ui/kbd";
import { Popover, PopoverClose, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@ui-sdk/react/toast";
import { moment } from "@/lib/temps";
import { FINE } from "@/lib/typographie";

// Menus du lecteur, posés sur la scène : sombres dans les deux thèmes (The Constant Stage Rule), ouverts au-dessus des
// commandes. Menus et popovers d'UI SDK s'ouvrent dans la top layer, au-dessus du lecteur en plein écran.

export const vitesseLisible = (v: number) => `${String(v).replace(".", ",")}×`;

// Vitesse de lecture : un menu des valeurs (cochée, la vitesse en cours), à la place d'un bouton qui les fait défiler.
// Les touches < et > du lecteur restent.
export function MenuVitesse({
  vitesse,
  vitesses,
  onChoisir,
  onOuvrir,
  bouton,
}: {
  vitesse: number;
  vitesses: readonly number[];
  onChoisir: (vitesse: number) => void;
  onOuvrir: (ouvert: boolean) => void;
  bouton: ReactElement<Record<string, unknown>>;
}) {
  return (
    <Menu onOpenChange={(open) => onOuvrir(open)}>
      <MenuTrigger render={bouton} />
      <MenuContent side="top" align="end" sideOffset={6} className="dark w-auto min-w-36">
        <MenuRadioGroup
          value={String(vitesse)}
          onValueChange={(v) => {
            if (v !== null) onChoisir(Number(v));
          }}
        >
          <MenuGroupLabel>Vitesse de lecture</MenuGroupLabel>
          {[...vitesses]
            .toSorted((a, b) => a - b)
            .map((v) => (
              <MenuRadioItem key={v} value={String(v)} className="tabular-nums">
                {v === 1 ? (
                  <>
                    {vitesseLisible(v)}
                    <span className="ml-auto pl-3 font-sans text-xs text-ink-3">Normale</span>
                  </>
                ) : (
                  vitesseLisible(v)
                )}
              </MenuRadioItem>
            ))}
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  );
}

export type Raccourci = { touches: string[]; action: string };

// Aide « ? » : la liste des raccourcis du clavier, ouverte par le bouton des commandes ou la touche ?. Les raccourcis ne
// valent que lorsque le lecteur a le focus (jamais sur toute la page) : l'aide le dit.
export function AideRaccourcis({
  raccourcis,
  ouvert,
  onOuvrir,
  bouton,
}: {
  raccourcis: Raccourci[];
  ouvert: boolean;
  onOuvrir: (ouvert: boolean) => void;
  bouton: ReactElement<Record<string, unknown>>;
}) {
  return (
    <Popover open={ouvert} onOpenChange={(open) => onOuvrir(open)}>
      <PopoverTrigger render={bouton} />
      <PopoverContent side="top" align="end" sideOffset={6} className="dark grid w-[22rem] gap-3 p-4">
        <div className="grid gap-0.5">
          <PopoverTitle className="flex items-center gap-2">
            <Keyboard className="size-4 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
            Raccourcis clavier
          </PopoverTitle>
          <PopoverDescription>Quand le focus est dans le lecteur</PopoverDescription>
        </div>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2">
          {raccourcis.map((r) => (
            <Fragment key={r.action}>
              <dt className="flex items-center gap-1">
                {r.touches.map((t, i) => (
                  <Fragment key={t}>
                    {i ? <span className="texte-meta text-ink-3">ou</span> : null}
                    <kbd className="inline-grid h-6 min-w-6 place-items-center rounded-chip border border-line-strong bg-surface-2 px-1.5 font-mono text-xs text-ink">
                      {t}
                    </kbd>
                  </Fragment>
                ))}
              </dt>
              <dd className="text-ink-2">{r.action}</dd>
            </Fragment>
          ))}
        </dl>
      </PopoverContent>
    </Popover>
  );
}

// Note d'un marque-page (bouton des commandes ou touche B) : petite fenêtre ancrée au bouton, au-dessus des commandes.
// Le marque-page est déjà posé quand elle s'ouvre : la fermer (X, Échap, clic ailleurs) le garde tel quel, Entrée ou
// ⌘ Entrée enregistre la note sur ce même repère, Maj Entrée va à la ligne. Les touches tapées dans le champ restent
// au champ (le lecteur ignore les champs de saisie). `instant` : le repère ouvert, null quand la fenêtre est fermée.
// `onOuvrir(true)` vient du bouton (poser un marque-page), `onOuvrir(false, reprendre)` de la fermeture : `reprendre`
// est faux pour un clic ailleurs, qui fait déjà ce qu'il fait (lecture ou pause sur l'image, autre chose dans la page).
// Une fenêtre du navigateur qui perd le focus (autre application, autre onglet) ne la ferme pas.
export function NoteMarquePage({
  instant,
  onOuvrir,
  onEcrire,
  bouton,
}: {
  instant: number | null;
  onOuvrir: (ouvert: boolean, reprendre: boolean) => void;
  onEcrire: (texte: string) => Promise<string | null>;
  bouton: ReactElement<Record<string, unknown>>;
}) {
  const champ = useRef<HTMLTextAreaElement>(null);
  return (
    <Popover
      open={instant !== null}
      onOpenChange={(ouvert, details) => {
        if (!ouvert && details.reason === "window-blur") return details.cancel();
        onOuvrir(ouvert, details.reason !== "outside-press");
      }}
    >
      <PopoverTrigger render={bouton} />
      {/* Posée au-dessus de la frise (24 px, 32 au doigt, plus l'écart) : le nouveau repère reste visible. */}
      <PopoverContent side="top" align="end" sideOffset={38} collisionPadding={8} initialFocus={() => champ.current} className="dark grid">
        {instant !== null ? <FormulaireNote instant={instant} champ={champ} onEcrire={onEcrire} onFermer={() => onOuvrir(false, true)} /> : null}
      </PopoverContent>
    </Popover>
  );
}

// Contenu de la fenêtre, remonté à chaque ouverture : le champ repart vide.
function FormulaireNote({
  instant,
  champ,
  onEcrire,
  onFermer,
}: {
  instant: number;
  champ: RefObject<HTMLTextAreaElement | null>;
  onEcrire: (texte: string) => Promise<string | null>;
  onFermer: () => void;
}) {
  const [texte, setTexte] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  // Fenêtre refermée (Échap, clic ailleurs, croix) pendant l'envoi : la réponse arrive après coup. Elle ne doit alors ni
  // fermer une autre note ouverte depuis, ni relancer la vidéo ; un refus se dit par un toast (le champ n'est plus là).
  const monte = useRef(false);
  useEffect(() => {
    monte.current = true;
    return () => {
      monte.current = false;
    };
  }, []);

  // Rien d'écrit : le marque-page reste simple. Sinon la fenêtre attend la réponse du serveur (le repère se peint
  // aussitôt sur la frise) et garde le texte si elle est refusée.
  async function enregistrer() {
    const contenu = texte.trim();
    if (!contenu) return onFermer();
    if (envoi) return;
    setEnvoi(true);
    setErreur(null);
    const refus = await onEcrire(contenu);
    if (!monte.current) {
      if (refus) toast.error(`Note non enregistrée${FINE}: ${refus}`);
      return;
    }
    if (!refus) return onFermer();
    setEnvoi(false);
    setErreur(refus);
    champ.current?.focus();
  }

  return (
    <form
      noValidate
      className="contents"
      onSubmit={(e) => {
        e.preventDefault();
        enregistrer().catch(console.error);
      }}
    >
      <div className="flex items-center gap-2">
        <Bookmark className="size-4 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
        <PopoverTitle className="min-w-0 flex-1">
          Marque-page à <span className="tabular-nums">{moment(instant)}</span>
        </PopoverTitle>
        <PopoverClose
          render={<Button type="button" variant="ghost" size="icon-sm" className="relative -my-1 -mr-1 text-ink-2" aria-label="Fermer sans note" />}
        >
          <X strokeWidth={1.75} aria-hidden="true" />
        </PopoverClose>
      </div>
      <Field invalid={erreur ? true : undefined} className="gap-1.5">
        <FieldLabel className="sr-only">Note pour ce marque-page (facultative)</FieldLabel>
        <Textarea
          ref={champ}
          rows={2}
          maxLength={1000}
          value={texte}
          placeholder="Ajouter une note (facultatif)"
          className="max-h-40 resize-none"
          onValueChange={(valeur) => {
            setTexte(valeur);
            setErreur(null);
          }}
          // Entrée enregistre, Maj Entrée va à la ligne.
          submitShortcut="enter"
          onSubmit={() => enregistrer().catch(console.error)}
        />
        <FieldError match>{erreur}</FieldError>
      </Field>
      <div className="flex items-center justify-end gap-3">
        <p className="texte-meta mr-auto hidden items-center gap-1.5 text-ink-3 pointer-fine:flex">
          <Kbd>Entrée</Kbd> enregistre
        </p>
        <Button type="submit" size="sm" disabled={envoi}>
          {envoi ? "Enregistrement…" : "Enregistrer"}
        </Button>
      </div>
    </form>
  );
}
