# Lot « affichage » : bascules, contrôle segmenté, onglets, jauges, replis, avatars, filets, barre d'outils, curseur, défilement, carrousel, panneaux, liste réordonnable

Fichiers : `components/ui/toggle.tsx`, `segmented-control.tsx` (remplace `toggle-group.tsx`, supprimé), `tabs.tsx`, `progress.tsx`, `meter.tsx`, `collapsible.tsx`, `accordion.tsx`, `avatar.tsx`, `separator.tsx`, `toolbar.tsx`, `slider.tsx`, `scroll-area.tsx`, `carousel.tsx`, `resizable.tsx`, `sortable-list.tsx` et sa primitive `lib/ui-sdk/sortable-list.ts`. Chaque partie garde le nom et les props de UI SDK (`@ui-sdk/react/<entrée>`) ; `className` y est une chaîne, jamais une fonction de l'état. Doc de référence : `node_modules/@ui-sdk/react/docs/components/<entrée>.md`.

**Non vérifié dans le navigateur** (décision de coordination : Turbopack refuse toutes les routes tant que les écrans ne compilent pas). Vérifié : `tsc` sans erreur sur ces fichiers, `eslint` propre, Prettier 160. À regarder en phase écrans, clair et sombre, 1440 et 393 px, au clavier : voir « À vérifier à l'écran » en bas.

## Pièges communs

- Attributs d'état posés **vides**. `data-open:`, `data-closed:`, `data-checked:`, `data-disabled:`, `data-vertical:`, `data-horizontal:` (variantes de shadcn, présence suffit) et `data-pressed:`, `data-dragging:`, `data-visible:` (variante native) marchent. **`data-selected:` ne marche pas** (shadcn attend `="true"`) : écrire `data-[selected]:` (onglets, indicateurs du carrousel).
- Un `data-slot` passé en prop est ignoré : chaque partie a le sien (`toggle`, `tabs-tab`, `segmented-control-item`…), à viser pour styler depuis un parent.
- Les données du projet passent en `data-*` sur la racine quand une variante doit atteindre les parties (`data-ton`, `data-taille` des jauges, `data-ton` du curseur, `data-size` de l'avatar) : la prop de variante se pose sur la racine seulement.

## toggle.tsx : `Toggle`, `ToggleGroup`, `ToggleIcon`

- `Toggle` : `variant` = `default` (discrète, pastille), `outline` (carte, filet appuyé, ombre posée), `outil` (barre d'outils : fantôme aux coins de 10 px, enfoncée = fond de survol et encre) ; `size` = `default` (40 px), `sm` (32), `lg` (48), `icone` (carré de 32, avec `variant="outil"`). Enfoncée (`default`, `outline`) : voile jaune, contour encre à 40 %. 44 px au doigt.
- API : `pressed` / `defaultPressed` / `onPressedChange(pressed, details)`. Dans un groupe, c'est le groupe qui décide (`value` sur chaque bascule).
- `ToggleGroup` : `value: string[]`, `onValueChange(valeurs, details)`, `multiple`, `deselectable`, `orientation`, `loop`. Un arrêt de tabulation, les flèches déplacent le focus **sans enfoncer** ; Espace ou Entrée enfonce. Style : rangée `gap-1`, colonne en vertical. Plus de variante `segment`, plus de `spacing`, plus de contexte qui pousse `variant`/`size` aux enfants : chaque `Toggle` porte les siens.
- `ToggleIcon` : icône à côté du libellé, cachée aux lecteurs d'écran ; `mirror` pour une icône qui indique un sens.
- `toggleVariants` reste exporté (lien habillé en bascule, rare).
- Anciens usages : `ToggleGroup variant="segment"` + `ToggleGroupItem` → **`SegmentedControl`** (ci-dessous). `ToggleGroupItem` → `Toggle` avec `value`. `data-slot="toggle"` passé à la main : à retirer.

## segmented-control.tsx : `SegmentedControl`, `SegmentedControlIndicator`, `SegmentedControlItem`

- Un seul choix parmi quelques options (vues, filtres d'un écran) : groupe radio dessiné en rail. Un arrêt de tabulation, les **flèches cochent** en passant, Espace coche.
- Composition imposée, indicateur compris (il dessine l'élément actif et glisse) :
  ```tsx
  <SegmentedControl aria-label="Affichage" value={vue} onValueChange={(v) => v && setVue(v)}>
    <SegmentedControlIndicator />
    <SegmentedControlItem value="liste">Liste</SegmentedControlItem>
    <SegmentedControlItem value="grille">Grille</SegmentedControlItem>
  </SegmentedControl>
  ```
- Valeur : `string | null` (pas un tableau). `onValueChange(valeur, details)` (raisons `item-press`, `list-navigation`). Un second clic sur l'élément coché ne décoche rien : plus besoin du `deselectable={false}` et du filtrage de l'ancien `controle-segmente.tsx`. `name`, `required`, `form` : il participe aux formulaires (radios natives cachées).
- Variante `largeur` : `auto` (défaut) ou `pleine` (toute la ligne, éléments de largeur égale ; ancien `pleineLargeur`).
- Dessin repris de `controle-segmente.tsx` : rail creux, 3 px, coins 12 px, cerné en sombre ; éléments de 32 px aux coins de 9 px, 13,5 px 500, écart 7 px, icônes 15 px (encre 3, encre quand coché) ; coché : 600, encre ; l'indicateur fait la carte blanche, le filet de contrôle et l'ombre posée (survol en sombre). Un libellé **texte** réserve sa largeur en 600 automatiquement ; pour un libellé composé (icône + texte + compteur), l'écran garde sa double couche (`Contenu` de `controle-segmente.tsx`). Compteur : reprendre la classe `COMPTEUR` de `controle-segmente.tsx` (mono 11,5 px).
- **Bêta UI SDK, repli `masquerSous`** : le focus itinérant ne saute pas un élément `display:none`. Un élément « masqué sous une largeur » ne doit **pas être rendu** (mesure du conteneur dans l'écran, `ResizeObserver`), pas caché en CSS. Cacher le rail entier (`@max-[…]:hidden` pour passer au menu) reste permis : tout le groupe sort de l'ordre de tabulation. Les icônes qui tombent (`sansIcone`) peuvent rester en CSS (ce ne sont pas des éléments).
- Le mode « liens » de `controle-segmente.tsx` (navigation par l'adresse, `aria-current`) n'est pas un contrôle segmenté : il reste un `<nav>` de liens.

## tabs.tsx : `Tabs`, `TabsList`, `TabsTab`, `TabsTabIcon`, `TabsPanel`

- Renommages : `TabsTrigger` → **`TabsTab`**, `TabsContent` → **`TabsPanel`**.
- **Activation automatique** (défaut de UI SDK) : les flèches choisissent l'onglet. L'ancien défaut `activation="manual"` est retiré ; le passer à la main pour un panneau lent à charger.
- `Tabs` : `value` / `defaultValue` / `onValueChange(valeur, details)` (valeur `string | null` : `onValueChange={(v) => v && setOnglet(v)}`, plus de `String(v)`), `orientation`, `loop`, `hiddenUntilFound`. Sans valeur, le premier onglet actif est choisi.
- `TabsList` : variante **`alignement`** = `texte` (défaut : le texte du premier onglet s'aligne sur le texte autour, la liste déborde de 8 px de chaque côté, filet aligné sur le texte) ou `cadre` (liste posée en barre avec son fond et `px-…` : filet bord à bord, marge de 12 px au bout). L'ancienne déduction depuis une classe `px-…` n'existe plus : **écrire `alignement="cadre"`** (toile des automatisations, `components/admin/workflow/editeur.tsx`).
- `TabsList` est posée dans une `ScrollArea` (`fondu="x"`) : la liste défile seule au téléphone, s'efface sur 24 px du côté caché (mesure faite par UI SDK, plus de `ResizeObserver` maison). **`className` habille le cadre** (marges, fond, `px-…`, `scroll-mt-…`) ; `ref` et les autres props vont à la liste (`role="tablist"`). Un onglet atteint au clavier ou touché prend le focus et vient dans la vue (plus de `scrollIntoView` au clic).
- `TabsTab` : 46 px, 15 px, encre 3 ; choisi : 600, encre, souligné de 2 px à la largeur du libellé (accent : encre, jaune en sombre). Un libellé **texte** réserve sa largeur en 600. Un compte suit le libellé en mono, dans les enfants. `render={<a href=… />}` pour des onglets qui naviguent. `disabled` : reste atteignable aux flèches.
- `TabsTabIcon` : icône décorative hors du nom ; un onglet icône seule garde un `aria-label`.
- `TabsPanel` : `keepMounted`, `hiddenUntilFound`. Arrêt de tabulation quand il n'a rien de focalisable, anneau rentré.
- `TabsIndicator` de UI SDK n'est pas exporté : le soulignement reste un pseudo-élément de l'onglet (même dessin qu'avant, sans glissement).

## progress.tsx : `Progress`, `ProgressTrack`, `ProgressIndicator`, `ProgressLabel`, `ProgressValue`

- **Composition explicite** (plus de piste ajoutée d'office) :
  ```tsx
  <Progress value={47} aria-label="Leçons faites">
    <ProgressTrack><ProgressIndicator /></ProgressTrack>
  </Progress>
  // avec libellé et valeur :
  <Progress value={47}><ProgressLabel>Leçons faites</ProgressLabel><ProgressValue /><ProgressTrack><ProgressIndicator /></ProgressTrack></Progress>
  ```
- Variantes **sur la racine seulement** : `ton` = `accent` (défaut), `jaune`, `attention`, `canevas` (scène) ; `taille` = `defaut` (6 px), `fine` (4 px), `epaisse` (14 px, coins de 5 px). Piste et remplissage les lisent (`data-ton`, `data-taille`). Plus de `ton`/`taille` sur `ProgressTrack` ni `ProgressIndicator`.
- Racine en grille : libellé et valeur sur une ligne, piste en dessous sur toute la largeur. Largeur, marges : `className` de la racine. Épaisseur sur mesure : `className` de `ProgressTrack` (`h-[5px]`, `h-2`), plus de `[&_[data-slot=progress-track]]:…` depuis la racine.
- `locale="fr-FR"` par défaut : `ProgressValue` écrit « 47 % » (espace fine insécable) dès le serveur, en mono à chiffres tabulaires, sans enfants.
- **`aria-valuetext` est écrasé par UI SDK** : l'ancien prop `aria-valuetext` traduit est retiré. Texte lu : `getValueLabel={(valeur, d) => \`${d.formatted}, envoi\`}` (`envoi-video.tsx`). Format de la valeur : `format`(options`Intl.NumberFormat` ou fonction).
- `value={null}` : indéterminée (remplissage plein qui pulse ; mouvement coupé en `prefers-reduced-motion` par la règle globale).
- `aria-hidden="true"` sur une barre que le texte voisin dit déjà : toujours possible sur la racine.
- Exportés aussi, pour `meter.tsx` : `JAUGE_RACINE`, `JAUGE_PISTE`, `JAUGE_REMPLISSAGE`, `JAUGE_LIBELLE`, `JAUGE_VALEUR`, type `ApparenceJauge`.

## meter.tsx : `Meter`, `MeterTrack`, `MeterIndicator`, `MeterLabel`, `MeterValue` (nouveau)

- Rôle `meter` : une mesure qui ne « finit » pas. **À utiliser** pour la part d'élèves qui ont terminé une leçon (statistiques, décrochage), un score, un quota ; `Progress` reste pour ce qui avance vers une fin (leçons faites, envoi). Même dessin, mêmes `ton` et `taille` sur la racine, même composition, `locale="fr-FR"`, `getValueLabel`, `format`. `value` obligatoire (jamais indéterminé).

## collapsible.tsx : `Collapsible`, `CollapsibleTrigger`, `CollapsiblePanel`

- Renommage : `CollapsibleContent` → **`CollapsiblePanel`**.
- API : `open` / `defaultOpen` / `onOpenChange(open, details)`, `onOpenChangeComplete`, `disabled` ; `keepMounted` et `hiddenUntilFound` sur le panneau.
- Style inchangé : un enfant `data-chevron` du déclencheur fait un demi-tour quand c'est ouvert ; panneau qui glisse en hauteur en 200 ms ; anneau rentré. `DECLENCHEUR_REPLI` est exporté (repris par l'accordéon).
- Pour des sections **en série** (modules d'un programme), passer à `Accordion`.

## accordion.tsx : `Accordion`, `AccordionItem`, `AccordionHeader`, `AccordionTrigger`, `AccordionPanel` (nouveau)

- Programme des formations (élève : `programme-formation.tsx`, `programme-lecon.tsx`), modules du constructeur si la toile de modules ne passe pas en `Tree`, décrochage par module (statistiques).
- `value: string[]` (toujours un tableau), `defaultValue={[moduleOuvert]}`, `onValueChange(valeurs, details)`, `multiple` (plusieurs modules ouverts : à poser pour le programme, qui le permettait), `collapsible={false}`, `keepMounted`, `hiddenUntilFound` (recherche dans la page des leçons d'un module fermé : conseillé côté élève). `AccordionItem` : `value`, `disabled`, `onOpenChange`.
- `AccordionHeader` rend un `h3` (le programme en avait un) ; `render={<h2 />}` pour un autre niveau. Tab passe d'un titre à l'autre, pas de flèches (motif APG).
- Style : filet entre les sections (`AccordionItem`), déclencheur pleine largeur, `text-left`, survol, 44 px au doigt, chevron `data-chevron` qui tourne ; panneau qui glisse en 200 ms. Marges intérieures (`px-5 py-3.5`) : à l'écran.
- Le lien « Revoir » posé à côté du déclencheur dans une sous-grille reste possible : `AccordionHeader` est le `h3`, le lien vit hors du bouton, dans l'`AccordionItem`.

## avatar.tsx : `Avatar`, `AvatarImage`, `AvatarFallback`

- `size` = `default` (32), `xs` (24), `sm` (28), `lg` (48), sur la racine. Initiales sur voile jaune, 11 px au plus petit. Les initiales restent pendant le chargement et en cas d'échec ; `delay` sur `AvatarFallback` évite leur éclair.
- **Retirés** (aucun usage) : `AvatarBadge`, `AvatarGroup`, `AvatarGroupCount`.

## separator.tsx : `Separator`

- Filet de 1 px (`bg-border`), horizontal ou vertical (`orientation`), `decorative` pour un filet purement visuel. Utilisable dans un composant serveur.

## toolbar.tsx : `Toolbar`, `ToolbarButton`, `ToolbarLink`, `ToolbarInput`, `ToolbarGroup`, `ToolbarSeparator` (nouveau)

- Barre de l'éditeur riche (`components/admin/editeur-riche/barre.tsx` l'importait déjà de `@ui-sdk/react/toolbar` sans style) : passer à `@/components/ui/toolbar`.
- `Toolbar` : une ligne qui défile sans barre visible, `gap-0.5`, `aria-label` obligatoire.
- `ToolbarButton`, `ToolbarLink` : outils fantômes de 32 px aux coins de 10 px, anneau rentré ; `size` = `texte` (défaut, `px-2.5`, 13 px) ou `icone` (carré de 32, `aria-label`). Remplacent `buttonVariants({ variant: "ghost", size: "icon-sm" })` + `anneau-dedans flex-none` de `BoutonOutil`.
- **Gras, italique, listes** (état qui reste) : `Toggle variant="outil" size="icone"` (avec `pressed` / `onPressedChange`), pas un `ToolbarButton` à `aria-pressed` maison. Une bascule rejoint seule la navigation de la barre.
- Menu (Bac à sable) : `<Menu><ToolbarButton render={<MenuTrigger />}>…</ToolbarButton><MenuContent>…</MenuContent></Menu>` ; Bas ouvre le menu.
- `disabled` : l'outil reste atteignable aux flèches (`aria-disabled`), estompé.
- `ToolbarSeparator` : trait de 20 px en travers (vertical dans une barre horizontale), `mx-1`, `bg-line-strong` ; remplace `Separateur`.
- Garder `onMouseDown={(e) => e.preventDefault()}` sur les outils de l'éditeur (la sélection du texte ne doit pas partir) : c'est un besoin de l'éditeur, pas du composant.

## slider.tsx : `Slider`, `SliderControl`, `SliderTrack`, `SliderIndicator`, `SliderThumb`, `SliderValue` (nouveau)

- Volume et frise du lecteur (`components/lecteur/timeline.tsx`, son de `lecteur.tsx`).
- `ton` sur la racine : `defaut` (rail creux de 5 px, remplissage en accent, poignée sur carte de 16 px cernée du filet de contrôle) ou `scene` (lecteur : rail blanc à 16 %, lecture en jaune, poignée blanche à halo jaune, anneau jaune). La poignée grossit au survol, au glisser, au focus clavier ; anneau de la règle de base sur la poignée (le focus est sur son `<input type="range">` caché), pointeurs fins seulement. Zone de pression de 24 px (32 au doigt).
- Composition :
  ```tsx
  <Slider ton="scene" value={secondes} min={0} max={duree} step={1} largeStep={30} onValueChange={(v, d) => …} onValueCommit={(v) => aller(v)} format={(s) => `${moment(s)} sur ${moment(duree)}`}>
    <SliderControl>
      <SliderTrack>
        {/* repères à soi : mémoire tampon, chapitres, marque-pages, en absolu et en % */}
        <SliderIndicator />
        <SliderThumb aria-label="Position dans la vidéo" />
      </SliderTrack>
    </SliderControl>
  </Slider>
  ```
- Ce que la frise doit savoir : `onValueChange` court pendant le glisser (montrer la cible), **`onValueCommit`** à la fin (déplacer la vidéo) : remplace `onGlisse` / `onAller` et tout le code `onPointerDown/Move/Up` et `onKeyDown`. Le texte lu passe par **`format`** (fonction de la valeur), pas `aria-valuetext`. Flèches : un `step` ; Page, Maj+flèche : `largeStep` (30 s) ; Début, Fin. L'ancien pas de 5 s aux flèches latérales et 30 s en haut/bas n'existe plus tel quel : `step={5}` et `largeStep={30}` s'en approchent (à trancher en phase écrans). La piste est la boîte positionnée : tampon (`w-[calc(var(--tampon)*100%)]`), chapitres et marque-pages s'y posent en absolu ; l'aimant des marque-pages et l'aperçu au survol restent du code de l'écran (survol sur `SliderControl`). La peinture image par image sans React : la valeur contrôlée suit `timeupdate` (4 fois par seconde), ou laisser la frise non contrôlée et passer par un `controller` (`createSliderController`).
- `orientation="vertical"` prévu (rail de 5 px de large, zone de 24 px), pour un volume vertical.
- `locale="fr-FR"` par défaut ; `SliderValue` en mono, chiffres tabulaires.

## scroll-area.tsx : `ScrollArea`, `ScrollAreaViewport`, `ScrollAreaContent`, `ScrollAreaScrollbar`, `ScrollAreaThumb`, `ScrollAreaCorner`, `ScrollAreaScrollToEnd` (nouveau)

- Toute liste qui défile seule (listes d'onglets, rangées au téléphone, panneau de programme, fil de questions avec `stickToEnd`).
- `ScrollArea` : variante **`fondu`** = `aucun` (défaut), `x`, `y` : masque de 24 px du côté où il reste du contenu, qui grandit avec ce qui reste (variables `--scroll-area-overflow-*` de UI SDK). Remplace les fondus maison (`data-debord`, `ResizeObserver`). Donner une taille à la racine (`h-…`, `max-h-…`, ou une grille).
- `ScrollAreaViewport` : le vrai défileur, pleine taille, anneau rentré quand il est arrêt de tabulation. `role="region"` + `aria-label` s'il mérite d'être trouvé, `role="log"` pour un fil.
- Sans `ScrollAreaScrollbar`, les barres du navigateur restent (couleurs de `globals.css`) ; avec : barre fine de 10 px, pouce `line-strong` (encre 3 au survol et au glisser), visible au défilement et au survol (`type="hover"` de UI SDK), `type="auto"` pour la garder.
- `ScrollAreaScrollToEnd` : pastille « revenir à la fin » centrée en bas, visible quand la vue a quitté la fin (avec `stickToEnd`).

## carousel.tsx : `Carousel`, `CarouselViewport`, `CarouselContent`, `CarouselItem`, `CarouselPrevious`, `CarouselNext`, `CarouselIndicatorGroup`, `CarouselIndicator`, `CarouselPlayToggle` (nouveau)

- « À découvrir » de l'accueil (`app/(eleve)/page.tsx`, grille `auto-fill` aujourd'hui), quand il y a plus d'offres qu'une rangée n'en montre. Une seule offre : garder la carte large, sans carrousel.
- Composition : `<Carousel aria-label="À découvrir" slidesPerPage="auto">` > `<CarouselViewport>` > `<CarouselContent>` > `<CarouselItem>` par offre (clé par identifiant) ; `<CarouselPrevious aria-label="Offres précédentes">` et `<CarouselNext aria-label="Offres suivantes">` avec `ChevronLeft` / `ChevronRight` (`strokeWidth={1.75}`), à poser dans l'en-tête de section.
- Largeurs (requêtes de **conteneur**, il faut un `@container` au-dessus, la zone de contenu en a un) : 85 % au téléphone (la suivante dépasse), 2 cartes dès 640 px, 3 dès 960 px ; 16 px entre les cartes. Le contenu de chaque carte prend toute la hauteur (`[&>*]:h-full`).
- Précédent / Suivant : ronds de 32 px à contour et ombre posée, 44 px au doigt, estompés au bout (`aria-disabled`, restent focalisables). Indicateurs : points de 8 px, l'actuel s'allonge à 20 px en accent (`data-[selected]`, piège de la bêta).
- Pas de rotation automatique (`defaultPlaying` à ne pas poser : une vitrine ne défile pas seule).

## resizable.tsx : `Resizable`, `ResizablePanel`, `ResizableHandle` (nouveau)

- Toile des automatisations et son panneau de droite (au-delà de 1100 px), éditeur et son aperçu.
- Poignée : filet de 1 px (`line`), qui s'épaissit à 3 px en accent (encre, jaune en sombre) au survol, au glisser et au focus ; zone de prise de 10 px (24 au doigt) fournie par UI SDK. `aria-label` obligatoire (« Redimensionner le panneau »).
- Le groupe doit avoir une taille (`h-full`, une grille) ; panneaux en `%` ou en unité (`defaultSize="360px"`, `minSize="320px"`), `collapsible`, `autoSaveId="toile-automatisations"` pour garder la disposition (donner un `id` aux panneaux). Panneaux en `overflow-hidden` : le défilement se pose dedans (`ScrollArea` ou `overflow-y-auto`).
- Clavier sur la poignée : flèches (pas de 1 %, Maj pour un grand pas), Entrée replie ou rouvre un panneau `collapsible`.

## sortable-list.tsx : `SortableList`, `SortableListItem`, `SortableListHandle` (nouveau, primitive maison)

- primitive `sortableList` dans `lib/ui-sdk/sortable-list.ts` (`definePrimitive` + `createChange` + **`createReorder`**), rendue par `createParts` (`ol` / `li` / `button`). Nom pris à la doc Core (« sortable list »).
- Pour réordonner **dans une liste** : modules d'une formation, leçons d'un module, étapes d'une check-list, questions d'un quiz (à la place de `ControleOrdre` et du glisser maison). Le passage d'une leçon dans un **autre module** n'est pas couvert (ce serait `createTransfer`) : il reste par « Déplacer vers… » (et Alt+↑/↓ au bord, si on le garde).
- Composition :
  ```tsx
  <SortableList value={ids} onValueChange={(ordre, details) => enregistrer(ordre)} aria-label="Modules" label={(id) => titres[id]}>
    {({ order }) =>
      order.map((id) => (
        <SortableListItem key={id} value={id} className="flex items-center gap-2">
          <SortableListHandle aria-label={`Déplacer ${guillemets(titres[id])}`}>
            <GripVertical strokeWidth={1.75} aria-hidden="true" />
          </SortableListHandle>
          …titre, menu…
        </SortableListItem>
      ))
    }
  </SortableList>
  ```
  **Rendre `order`** (enfants en fonction) : pendant un déplacement, c'est l'ordre en cours ; au repos, `value`.
- Options : `value` / `defaultValue: string[]`, `onValueChange(ordre, details)` (raisons `drag`, `move-key`, `imperative` ; `details.cancel()` refuse), `orientation` (`vertical` par défaut, `horizontal`, `grid`), `preview` (copie qui suit le pointeur au-dessus de la page, défilement aux bords : pour une liste dans un panneau qui défile ; lu à la création), `disabled` (toute la liste), `label(id)` (nom lu, sinon le texte de la ligne), `message(m)` (annonces ; défaut français, `messageReorder` exporté de `lib/ui-sdk/sortable-list.ts`). `SortableListItem` : `value`, `disabled` (ne se saisit pas, s'écarte quand même).
- Clavier, **sur la poignée** (un bouton par ligne, chacun son arrêt de tabulation, les autres contrôles de la ligne restent libres) : Espace ou Entrée saisit, flèches, Début et Fin déplacent, Espace ou Entrée pose, Échap remet, Tab remet et continue. Annonces en français (« « Titre » saisi, position 2 sur 5… », « … posé en position 4 sur 5. »). La poignée porte `aria-pressed` pendant la saisie et les consignes en `aria-description`.
- Pointeur : glisser la poignée (quelques pixels avant de partir, un clic reste un clic). La ligne saisie se soulève (fond de carte, ombre flottante, suit le pointeur par `--drag-x` / `--drag-y`) ; au clavier, elle reste cernée d'un filet d'accent (`data-moving`). Racine : `data-moving`, `data-dragging` pendant un déplacement.
- Agent : `move(id, index)` est déclaré comme action (`agent.actions`).

## À vérifier à l'écran (phase écrans)

- Contrôle segmenté : l'indicateur ne doit pas glisser depuis le coin au premier rendu ; s'il le fait, couper la transition tant que rien n'a été coché.
- Onglets dans la `ScrollArea` : fondus à 393 px, `-mx` de l'alignement texte, filet sous la liste, anneau rentré non rogné, `scroll-mt` d'`onglets-lecon.tsx` (il est sur le cadre).
- Jauges `epaisse` en sombre : fond de piste (`surface-2` contre `ink/14`, l'ordre des règles tranche).
- Curseur : anneau de focus sur la poignée (variante `has-focus-visible`), halo jaune en scène.
- Masque `fondu` de la `ScrollArea` : la variable non héritée est lue sur la racine même ; vérifier que le dégradé s'affiche (Tailwind doit écrire `calc(100% - min(24px, …))`).
- Liste réordonnable : focus gardé sur la poignée après chaque pas, translation au glisser, annonces lues (VoiceOver).
- Carrousel : basis en requêtes de conteneur, cartes sans contour coupé (`-m-1 p-1` du viewport).
