"use client";

import { Plus } from "lucide-react";
import dynamic from "next/dynamic";
import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { enregistrerContenu } from "@/app/(admin)/admin/formations/actions";
import { JoindreFichier } from "@/components/admin/constructeur/joindre-fichier";
import { useSauvegardeAuto } from "@/components/admin/constructeur/use-sauvegarde-auto";
import { Button } from "@/components/admin/controles";
import { BasculeMarkdown, BoutonOutil, RangeeOutils, type Mise } from "@/components/admin/editeur-riche/barre";
import { Skeleton } from "@/components/ui/skeleton";
import { estimerLecture, formaterMinutes } from "@/lib/duree";
import { formaterNombre } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Insère un bloc à la place de la sélection, seul sur ses lignes (une ligne vide avant et après) ; le curseur se pose
// juste après le bloc.
function insererBloc(texte: string, debut: number, fin: number, bloc: string) {
  const avant = texte.slice(0, debut);
  const apres = texte.slice(fin);
  const ouverture = avant === "" || avant.endsWith("\n\n") ? "" : avant.endsWith("\n") ? "\n" : "\n\n";
  const fermeture = apres.startsWith("\n\n") ? "" : apres.startsWith("\n") ? "\n" : "\n\n";
  const insere = ouverture + bloc + fermeture;
  const curseur = avant.length + ouverture.length + bloc.length;
  return { texte: avant + insere + apres, debut: curseur, fin: curseur };
}

// Applique une mise en forme à la sélection (source Markdown) ; renvoie le nouveau texte et la sélection à restaurer.
function appliquer(texte: string, debut: number, fin: number, mise: Mise) {
  const sel = texte.slice(debut, fin);
  const entourer = (avant: string, apres: string, defaut: string) => {
    const contenu = sel || defaut;
    return {
      texte: texte.slice(0, debut) + avant + contenu + apres + texte.slice(fin),
      debut: debut + avant.length,
      fin: debut + avant.length + contenu.length,
    };
  };
  const prefixer = (prefixe: (i: number) => string) => {
    const debutLigne = texte.lastIndexOf("\n", debut - 1) + 1;
    const bloc = texte.slice(debutLigne, fin) || "";
    const lignes = bloc.split("\n").map((l, i) => prefixe(i) + l);
    const nouveau = lignes.join("\n");
    return { texte: texte.slice(0, debutLigne) + nouveau + texte.slice(fin), debut: debutLigne, fin: debutLigne + nouveau.length };
  };
  switch (mise) {
    case "gras":
      return entourer("**", "**", "texte en gras");
    case "italique":
      return entourer("*", "*", "texte en italique");
    case "code":
      return sel.includes("\n") ? entourer("```\n", "\n```", "") : entourer("`", "`", "code");
    case "lien": {
      const contenu = sel || "texte du lien";
      const avant = `[${contenu}](`;
      const url = "https://";
      return { texte: texte.slice(0, debut) + avant + url + ")" + texte.slice(fin), debut: debut + avant.length, fin: debut + avant.length + url.length };
    }
    case "h2":
      return prefixer(() => "## ");
    case "puces":
      return prefixer(() => "- ");
    case "numeros":
      return prefixer((i) => `${i + 1}. `);
    case "encadre":
      return prefixer(() => "> ");
  }
}

// Hauteur du squelette : celle de l'éditeur qu'il annonce (la fonction de chargement de next/dynamic ne reçoit pas de
// propriétés).
const Compact = createContext(false);

// Pendant le chargement de l'éditeur riche : la barre et la zone d'écriture à leurs dimensions finales (pas de saut).
function SqueletteEditeur() {
  const compact = useContext(Compact);
  return (
    <div aria-hidden="true">
      <div className="flex h-11 items-center gap-1.5 border-b border-line bg-surface-2 pr-2 pl-2.5 sm:pr-3">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="size-6 flex-none" />
        ))}
        <Skeleton className="ml-auto h-6 w-8 @min-[480px]:w-24" />
      </div>
      <div className={cn("grid content-start gap-3 bg-background px-bloc py-[18px]", compact ? "min-h-[180px]" : "min-h-[280px] @min-[760px]:min-h-[440px]")}>
        <Skeleton className="h-4 w-3/4 max-w-[420px]" />
        <Skeleton className="h-4 w-1/2 max-w-[300px]" />
      </div>
    </div>
  );
}

const EditeurRiche = dynamic(() => import("@/components/admin/editeur-riche/editeur-riche"), { ssr: false, loading: () => <SqueletteEditeur /> });

// Éditeur de texte unique de l'administration : leçons, introductions, description d'une vidéo, page d'aide, messages
// de fin, corrigé type d'un atelier. On écrit dans le rendu de la page de l'élève (éditeur riche Tiptap, chargé à la
// demande, components/admin/editeur-riche/) et le texte enregistré reste du Markdown, lu par ContenuMarkdown. Le bouton
// « Markdown » de la barre bascule vers la source brute (même barre d'outils, qui écrit alors la syntaxe), pour les cas
// tordus ; on revient au texte mis en forme du même bouton. Pied avec le nombre de mots. Contrôlé : la valeur et son
// enregistrement appartiennent à l'appelant (enregistrement seul pour une leçon, « Publier » pour la page d'aide, «
// Enregistrer » dans une fenêtre). Un texte ouvert sans être modifié n'est jamais renvoyé réécrit (editeur-riche.tsx).
// - `compact` : hauteur qui suit le texte, 180 px au moins et 60 % de l'écran au plus (introduction, description,
// message, corrigé) ; sinon une leçon texte, 280 px puis 440 px dès 760 px ; - `apercuVide` : ce que l'élève lit quand
// le texte est vide (le texte par défaut de la page d'aide), montré sous le champ vide ; `apercu` (transformation de
// l'ancien aperçu) n'a plus d'effet : on lit le texte tel qu'il part ; - `outils` : boutons ajoutés au bout de la barre
// ; `bacASable` : le menu des bacs à sable (leçons seulement) ; - `pied` : remplace le pied par défaut (mots, temps de
// lecture) ; `autoFocus` : curseur à la fin dès l'ouverture. ⌘B, ⌘I et ⌘K (lien) dans le champ : ⌘K y fait un lien, la
// recherche de l'administration ne s'ouvre pas (elle ignore une touche déjà traitée). Focus : contour encre (jaune en
// sombre) et halo jaune de 3 px sur le cadre quand on écrit. 16 px au doigt.
export function EditeurMarkdown({
  id,
  valeur: texte,
  onChange: changer,
  onBlur,
  libelle,
  compact = false,
  placeholder,
  maxLength,
  apercuVide,
  outils,
  bacASable = false,
  pied,
  decritPar,
  invalide,
  plat = false,
  autoFocus = false,
  className,
}: {
  id: string;
  valeur: string;
  onChange: (valeur: string) => void;
  onBlur?: () => void;
  libelle: string;
  compact?: boolean;
  placeholder?: string;
  maxLength?: number;
  apercu?: (texte: string) => string;
  apercuVide?: ReactNode;
  outils?: ReactNode;
  bacASable?: boolean;
  pied?: ReactNode;
  decritPar?: string;
  invalide?: boolean;
  // Posé à plat dans une carte qui le cerne déjà (page d'aide des réglages) : ni bord ni coins.
  plat?: boolean;
  autoFocus?: boolean;
  className?: string;
}) {
  const [source, setSource] = useState(false);
  const champ = useRef<HTMLTextAreaElement>(null);

  // Modèle de bac à sable (menu « Bac à sable ») : inséré au curseur, puis le focus revient au champ.
  function insererBacASable(bloc: string) {
    const el = champ.current;
    if (!el) return;
    const r = insererBloc(texte, el.selectionStart, el.selectionEnd, bloc);
    changer(r.texte);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(r.debut, r.fin);
    });
  }

  function mettreEnForme(mise: Mise) {
    const el = champ.current;
    if (!el) return;
    const r = appliquer(texte, el.selectionStart, el.selectionEnd, mise);
    changer(r.texte);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(r.debut, r.fin);
    });
  }

  const mots = texte.trim() ? texte.trim().split(/\s+/).length : 0;
  const hauteur = compact ? "min-h-[180px] max-h-[60dvh]" : "min-h-[280px] @min-[760px]:min-h-[440px]";
  const bascule = <BasculeMarkdown source={source} onChange={setSource} libelle={libelle} />;

  return (
    <div
      className={cn(
        "@container grid grid-cols-[minmax(0,1fr)] overflow-hidden bg-surface",
        !plat &&
          "rounded-panneau border border-line transition-[border-color,box-shadow] duration-150 ease-fil has-[textarea:focus]:border-primary has-[textarea:focus]:shadow-[0_0_0_3px_var(--focus-ring)] has-[.ProseMirror-focused]:border-primary has-[.ProseMirror-focused]:shadow-[0_0_0_3px_var(--focus-ring)] dark:border-line-strong",
        plat && "has-[textarea:focus-visible]:[&_textarea]:shadow-[inset_0_0_0_2px_var(--primary)] has-[.ProseMirror-focused]:[&_.ProseMirror]:outline-none",
        invalide && "border-error",
        className,
      )}
    >
      {source ? (
        <>
          <div className="flex items-center gap-2 border-b border-line bg-surface-2 py-1.5 pr-2 pl-1.5 sm:pr-3 sm:pl-2">
            <RangeeOutils
              bacASable={bacASable}
              insererBac={insererBacASable}
              focusApresBac={() => champ.current}
              outils={outils}
              outil={({ mise, libelle: nom, Icone, raccourci }) => (
                <BoutonOutil key={mise} libelle={nom} Icone={Icone} raccourci={raccourci} onClick={() => mettreEnForme(mise)} />
              )}
            />
            {bascule}
          </div>
          <div className="grid">
            <label htmlFor={id} className="sr-only">
              {libelle}
            </label>
            <textarea
              ref={champ}
              id={id}
              value={texte}
              spellCheck
              autoFocus
              maxLength={maxLength}
              aria-describedby={decritPar}
              aria-invalid={invalide || undefined}
              onChange={(e) => changer(e.target.value)}
              onBlur={onBlur}
              onKeyDown={(e) => {
                if (!(e.metaKey || e.ctrlKey)) return;
                const raccourcis: Record<string, Mise> = { b: "gras", i: "italique", k: "lien" };
                const mise = raccourcis[e.key.toLowerCase()];
                if (mise) {
                  e.preventDefault();
                  mettreEnForme(mise);
                }
              }}
              placeholder={placeholder}
              className={cn(
                "block size-full resize-y bg-surface px-bloc py-[18px] font-mono text-base leading-[1.75] text-ink outline-none placeholder:text-indicatif @min-[760px]:text-[0.875rem] pointer-coarse:text-base",
                compact ? "field-sizing-content" : "",
                hauteur,
              )}
            />
          </div>
        </>
      ) : (
        <Compact.Provider value={compact}>
          <EditeurRiche
            id={id}
            valeur={texte}
            onChange={changer}
            onBlur={onBlur}
            libelle={libelle}
            placeholder={placeholder}
            maxLength={maxLength}
            decritPar={decritPar}
            invalide={invalide}
            bacASable={bacASable}
            outils={outils}
            aCote={bascule}
            autoFocus={autoFocus}
            compact={compact}
          />
        </Compact.Provider>
      )}

      {!texte.trim() && apercuVide ? <div className="grid content-start gap-3 border-t border-line bg-background px-bloc py-[18px]">{apercuVide}</div> : null}

      {pied ?? (
        <div className="texte-meta flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line px-bloc py-2.5 text-ink-3">
          <span>
            <span className="donnee text-xs">{formaterNombre(mots)}</span> mot{mots > 1 ? "s" : ""}
            {mots ? (
              <>
                {" "}
                · <span className="donnee text-xs">{formaterMinutes(estimerLecture(texte))}</span> de lecture
              </>
            ) : null}
          </span>
          {source ? (
            <span className="donnee hidden text-xs @min-[560px]:inline">## titre · **gras** · *italique* · - liste · &gt; encadré · `code`</span>
          ) : null}
        </div>
      )}
    </div>
  );
}

// Contenu Markdown d'une leçon (texte d'une leçon Texte, description d'une vidéo, introduction), enregistré seul comme
// le reste du constructeur ; sur une leçon publiée, gardé en brouillon de modification jusqu'à « Publier les changements »
// (use-sauvegarde-auto.ts).
// `version` : le texte en base tel que reçu (contrôle de version, lib/version-contenu.ts) ; `nom` : ce que c'est, dit à la
// publication (« le texte », « la description », « l’introduction »). `fichiers` : « Joindre un fichier » au bout de la
// barre (texte d'une leçon Texte, description d'une vidéo). `bacASable` : fonction « Bacs à sable » allumée.
export function ContenuLecon({
  leconId,
  contenuInitial,
  version,
  nom,
  libelle,
  compact = false,
  fichiers = false,
  bacASable,
  placeholder,
  autoFocus,
}: {
  leconId: string;
  contenuInitial: string;
  version: string | null;
  nom: string;
  libelle: string;
  compact?: boolean;
  fichiers?: boolean;
  bacASable: boolean;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const { valeur, changer, enregistrer } = useSauvegardeAuto({
    cle: `contenu:${leconId}`,
    nom,
    initial: contenuInitial,
    version,
    envoyer: (contenuMd, versionEnvoyee) => enregistrerContenu({ id: leconId, contenuMd, version: versionEnvoyee }),
  });
  return (
    <EditeurMarkdown
      id={`markdown-${leconId}`}
      valeur={valeur}
      onChange={changer}
      onBlur={() => enregistrer()}
      libelle={libelle}
      compact={compact}
      bacASable={bacASable}
      outils={fichiers ? <JoindreFichier leconId={leconId} changer={changer} /> : undefined}
      autoFocus={autoFocus}
      placeholder={placeholder ?? "Écrivez la leçon ici, la barre met en forme titres, gras, listes, encadrés, code et liens"}
    />
  );
}

// Introduction facultative au-dessus des questions, des étapes ou de la consigne. Vide, elle tient en une ligne
// (« Ajouter une introduction ») au lieu d'occuper 230 px avant le vrai contenu ; avec du texte, l'éditeur est déplié.
// L'aide se lit sous le titre de section, pas rejetée au bord droit.
export function IntroductionLecon({
  leconId,
  contenuInitial,
  version,
  aide,
  bacASable,
}: {
  leconId: string;
  contenuInitial: string;
  version: string | null;
  aide: string;
  bacASable: boolean;
}) {
  const [ouverte, setOuverte] = useState(contenuInitial.trim() !== "");
  // Ouverte par le bouton : le curseur s'y pose dès que l'éditeur est chargé.
  const [focaliser, setFocaliser] = useState(false);
  return (
    <section aria-labelledby={`introduction-${leconId}`} className="grid gap-2.5">
      <div className="grid gap-0.5">
        <h2 id={`introduction-${leconId}`} className="titre-carte">
          Introduction
        </h2>
        <p className="texte-meta max-w-texte text-ink-3">{aide}</p>
      </div>
      {ouverte ? (
        <ContenuLecon
          leconId={leconId}
          contenuInitial={contenuInitial}
          version={version}
          nom="l’introduction"
          libelle="Introduction de la leçon, en Markdown"
          compact
          bacASable={bacASable}
          placeholder="Quelques lignes pour situer la leçon"
          autoFocus={focaliser}
        />
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-fit"
          onClick={() => {
            setFocaliser(true);
            setOuverte(true);
          }}
        >
          <Plus strokeWidth={1.75} aria-hidden="true" />
          Ajouter une introduction
        </Button>
      )}
    </section>
  );
}
