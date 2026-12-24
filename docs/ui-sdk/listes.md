# Lot « listes » : menus, listes à choix, palette, pagination

Fichiers : `components/ui/menu.tsx`, `select.tsx`, `combobox.tsx`, `autocomplete.tsx`, `command.tsx`, `listbox.tsx`, `pagination.tsx`, `trigger-menu.tsx`, `token-input.tsx`, `tree.tsx`, plus `annonces.ts` (annonces françaises partagées). `dropdown-menu.tsx` est supprimé.

Règles communes :

- Les parties portent les noms et les props de UI SDK (doc : `node_modules/@ui-sdk/react/docs/components/<nom>.md`). Seul ajout : le style du projet et des défauts en français.
- `className` des parties habillées n'accepte qu'une chaîne (elle est fusionnée avec la nôtre). Pour un style selon l'état, utiliser les attributs `data-*` en variantes Tailwind à crochets : `data-[highlighted]:`, `data-[selected]:`, `data-[checked]:` (jamais `data-selected:`, qui attend `="true"`).
- Les parties sans style propre sont réexportées telles quelles (`MenuItemIndicator`, `SelectGroup`, `ComboboxValue`…), avec les contrôleurs (`createMenuController`, `createSelectController`…) et les types utiles (`MenuData`, `ListData`…).
- Popups dans la top layer : ni Portal ni Positioner. Placement sur la partie contenu (`side`, `align`, `sideOffset`). Ne pas poser de popup dans une carte ou un lien cliquable.
- Annonces (lecteurs d'écran) en français par défaut : « 3 résultats », « Aucun résultat », « Chargement », « « Make » retiré de la sélection » (`annonceListe`), attente « En cours ». Une prop `announcement` / `pendingAnnouncement` passée par l'écran l'emporte.
- `render={<Link href="…" />}` marche aussi depuis un composant serveur : `MenuTrigger`, `MenuItem`, `PaginationLink` et les étapes de pagination passent par `renduClonable` (`components/ui/rendu.ts`, piège de la bêta, voir plus bas).
- Constantes de style exportées pour les autres lots : `APPARITION_FLOTTANTE` (entrée et sortie des listes flottantes), `CONTENU_FLOTTANT` (boîte : filet, fond popover, ombre flottante, coins 14 px, 5 px de marge), `ELEMENT_LISTE`, `RACCOURCI` (menu.tsx) ; `OPTION`, `CocheOption`, `BOUTON_DANS_CHAMP` (select.tsx). `popover.tsx` importe `APPARITION_FLOTTANTE` d'ici.

## menu.tsx (`@ui-sdk/react/menu`)

Parties : `Menu`, `MenuTrigger`, `MenuContextTrigger`, `MenuContent`, `MenuItem`, `MenuItemIcon`, `MenuItemIndicator`, `MenuShortcut`, `MenuCheckboxItem`, `MenuRadioGroup`, `MenuRadioItem`, `MenuGroup`, `MenuGroupLabel`, `MenuSeparator`, `MenuSub`, `MenuSubTrigger`, `MenuSubContent`, `MenuItems`, `createMenuController`.

Défauts du projet :

- `Menu` : `pendingAnnouncement="Chargement"` ; `modal` reste à `"pointer"` (défaut de UI SDK) : aucun menu ne bloque le défilement, menus d'en-tête compris. Ne pas passer `modal`.
- `MenuContent` : `side="bottom"`, `align="start"`, `sideOffset={4}`, largeur de l'ancre avec 8 rem au moins (`w-(--anchor-width) min-w-32`, à remplacer par `className="w-56"` par exemple), hauteur limitée à la place disponible, défilement.
- `MenuSubContent` : `side="right"`, `align="start"`, `sideOffset={0}`, 10 rem au moins. Le chevron du `MenuSubTrigger` est ajouté d'office.
- Éléments de 38 px, icône 16 px en encre 3, atteint sur Survol avec l'icône en accent, anneau vers l'intérieur au clavier.
- `destructive` sur `MenuItem` : texte et icône en erreur, fond d'erreur doux quand atteint. À mettre en dernier.
- Cases et radios : coche à droite ajoutée d'office (ne pas poser `MenuItemIndicator` soi-même).
- Icônes : les mettre dans `MenuItemIcon` ; un élément sans icône dans un menu qui en a s'aligne seul sur le texte des autres.

Ce que les écrans doivent savoir (anciens noms → nouveaux) :

| Avant (`dropdown-menu`) | Maintenant (`menu`) |
| --- | --- |
| `DropdownMenu` | `Menu` |
| `DropdownMenuTrigger render={…}` | `MenuTrigger render={…}` |
| `DropdownMenuContent` | `MenuContent` (mêmes défauts de placement) |
| `DropdownMenuItem onClick={fn}` | `MenuItem onSelect={fn}` : Entrée et Espace ne font pas de clic, seul `onSelect` (ou `onAction(value)` sur `Menu`) part dans tous les cas. `event.preventDefault()` dans `onSelect` garde le menu ouvert. Une promesse rendue met l'élément en attente |
| `variant="destructive"` | `destructive` |
| `closeOnClick` | `closeOnSelect` |
| `inset` | supprimé : `MenuItemIcon` sur les autres éléments aligne le texte |
| `DropdownMenuLinkItem href="…"` | `MenuItem render={<Link href="…" />}` (ou `<a>`), fermeture au choix comme un élément |
| `DropdownMenuLabel` | `MenuGroupLabel`, dans un `MenuGroup` ou un `MenuRadioGroup` |
| `DropdownMenuShortcut>⌘K<` | `MenuItem shortcut="mod+k"` + `<MenuShortcut />` dans l'élément (touches selon la plateforme) ; c'est un affichage, le raccourci reste à brancher (`useShortcut`), sauf menu en données (`items`) |
| `DropdownMenuCheckboxItem checked onCheckedChange` | `MenuCheckboxItem value="…" checked onCheckedChange={(checked, details) => …}` : `value` est obligatoire |
| `DropdownMenuRadioGroup value onValueChange` | `MenuRadioGroup value onValueChange={(value, details) => …}` |
| `DropdownMenuPortal` | supprimé (top layer) |
| `DropdownMenuSub/SubTrigger/SubContent` | `MenuSub` / `MenuSubTrigger` / `MenuSubContent` |
| `finalFocus={true/false}` | `finalFocus="trigger"` / `"none"`, ou sélecteur, élément, fonction |

Un menu par ligne d'un tableau : un seul `Menu` avec `controller={createMenuController()}` et un `MenuTrigger controller={…} payload={ligne}` par ligne ; le contenu lit la ligne par `children={(etat) => …}` (`etat.payload`). Menu au clic droit : `MenuContextTrigger`.

## select.tsx (`@ui-sdk/react/select`)

Parties : `Select`, `SelectLabel`, `SelectTrigger`, `SelectValue`, `SelectValueIcon`, `SelectClear`, `SelectContent`, `SelectList`, `SelectInput`, `SelectItem`, `SelectItemText`, `SelectItemIcon`, `SelectItemIndicator`, `SelectGroup`, `SelectGroupLabel`, `SelectSeparator`, `SelectSelectAll`, `SelectEmpty`, `SelectStatus`, `SelectItems`, `createSelectController`.

- Remplace tout `<select>` natif. Valeur : `T | null` (une), `T[]` avec `multiple`. `onValueChange(value, details)`.
- `SelectTrigger` : dessiné comme un champ (40 px, coins 12 px, contour de contrôle, ombre posée, 16 px), chevron ajouté d'office ; contour encre et halo jaune au clavier et liste ouverte ; `aria-invalid` en erreur. Admin : `className="rounded-md"` pour les coins de 10 px.
- `SelectValue` : texte indicatif (`placeholder` sur `Select`) en encre 3, tronqué. Avec `multiple`, `maxLabels` et `getMoreLabel={(n) => \`${n} de plus\`}` (le défaut de UI SDK est en anglais).
- `SelectClear` : croix de 24 px, nommée « Effacer la sélection » ; à poser à côté du déclencheur, jamais dedans.
- `SelectContent` : `side="bottom"`, `align="start"`, `sideOffset={6}`, au moins la largeur du déclencheur. Avec `SelectInput`, mettre les options dans `SelectList` : la recherche reste en haut, la liste défile.
- `SelectItem` : option de 40 px, coche à droite ajoutée d'office, choisie en 500. `SelectEmpty` affiche « Aucun résultat » par défaut, `SelectSelectAll` « Tout sélectionner ».
- Nommer : `SelectLabel`, `FieldLabel` dans un `Field`, ou `aria-label` sur `SelectTrigger`. Garder `items` sur `Select` quand les options viennent d'un tableau : le déclencheur connaît les libellés avant la première ouverture.

## combobox.tsx (`@ui-sdk/react/combobox`)

Parties : `Combobox`, `ComboboxLabel`, `ComboboxInput`, `ComboboxTrigger`, `ComboboxClear`, `ComboboxContent`, `ComboboxList`, `ComboboxItem`, `ComboboxItemText`, `ComboboxItemIcon`, `ComboboxItemIndicator`, `ComboboxGroup`, `ComboboxGroupLabel`, `ComboboxSeparator`, `ComboboxEmpty`, `ComboboxStatus`, `ComboboxSelectAll`, `ComboboxCreate`, `ComboboxChips`, `ComboboxChip`, `ComboboxChipsOverflow`, `ComboboxValue`, `ComboboxValueIcon`, `ComboboxItems`, `createComboboxController`.

Composition du projet :

```tsx
// Une valeur
<Combobox items={…} onValueChange={(valeur) => …}>
  <ComboboxLabel>Formation</ComboboxLabel>
  <InputGroup>
    <ComboboxInput placeholder="Rechercher une formation" />
    <InputGroupAddon align="inline-end">
      <ComboboxClear />
      <ComboboxTrigger />
    </InputGroupAddon>
  </InputGroup>
  <ComboboxContent>
    <ComboboxEmpty />
    <ComboboxList>{/* ComboboxItem, ComboboxGroup + ComboboxGroupLabel */}</ComboboxList>
  </ComboboxContent>
</Combobox>

// Plusieurs, à puces, avec création
<Combobox multiple value={tags} onValueChange={setTags} itemToLabel={libelle}>
  <ComboboxChips>
    <ComboboxValue>{(etat) => (etat.value as string[]).map((v) => <ComboboxChip key={v} value={v} />)}</ComboboxValue>
    <ComboboxInput placeholder="Ajouter un tag" />
  </ComboboxChips>
  <ComboboxContent>
    <ComboboxList>
      {/* items */}
      <ComboboxCreate minLength={2} onCreate={async (texte) => { … }} />
    </ComboboxList>
  </ComboboxContent>
</Combobox>
```

- `ComboboxInput` seul : un champ. Dans un `InputGroup` ou dans `ComboboxChips` : sans cadre, le parent porte le contour et le halo.
- `ComboboxTrigger` (chevron, « Afficher les choix ») et `ComboboxClear` (croix, « Effacer la sélection ») : boutons de 24 px ; dans un `InputGroup`, le chevron se cache tant que la croix est là.
- `ComboboxContent` : largeur de l'ancre (le champ, ou la boîte des puces : plus besoin d'ancre à la main), 12 rem au moins, `sideOffset={6}`. Un `ComboboxInput` ou un `InputGroup` posé dans le contenu (recherche dans la liste) prend une marge de 5 px.
- `ComboboxItem` : option de 40 px, coche à droite d'office, anneau vers l'intérieur sur l'option atteinte (le focus reste dans le champ).
- `ComboboxEmpty` : hors de `ComboboxList`, dans `ComboboxContent` ; « Aucun résultat » ou « Chargement… » par défaut, visible seulement quand rien ne correspond.
- `ComboboxChip` : pastille de 26 px avec son libellé (celui de `itemToLabel` ou de l'option si on ne passe pas d'enfant) et sa croix « Retirer « … » » ajoutée d'office (absente si la combobox est désactivée). Ne pas poser `ComboboxChipRemove` soi-même (non exporté).
- `ComboboxCreate` : « Créer « texte » », puis « Création de « texte »… » pendant la promesse, et le message de l'erreur rejetée ; des enfants passés remplacent ce texte. `onCreate` ne choisit rien : ajouter l'option et la choisir après l'enregistrement.

Anciens noms → nouveaux :

| Avant | Maintenant |
| --- | --- |
| `inputValue` / `onInputValueChange` / `defaultInputValue` | `query` / `onQueryChange(query, details)` / `defaultQuery` |
| `itemToStringLabel` | `itemToLabel` |
| `itemToStringValue` | `itemToValue` |
| `filteredItems` (filtré par l'écran) | rendre ses propres `ComboboxItem` et passer `filter={false}` |
| `items` + `ComboboxList` en fonction `(item) => …` | `items` sur `Combobox` (données) et, pour du style, ses propres `ComboboxItem` dans `ComboboxList` ; ou `ComboboxList` en fonction de l'état : `{(etat) => etat.items.map(…)}` |
| `ComboboxCollection`, `ComboboxGroup items` | supprimés : rendre les options du groupe soi-même |
| `ComboboxLabel` (titre de groupe) | `ComboboxGroupLabel` ; `ComboboxLabel` est désormais le libellé du champ |
| `ComboboxInput showTrigger showClear` | `InputGroup` + `ComboboxTrigger` + `ComboboxClear` (voir plus haut) |
| `ComboboxChipsInput` | `ComboboxInput` dans `ComboboxChips` |
| `ComboboxChip showRemove` | croix toujours là ; `disabled` sur `Combobox` les retire |
| `useComboboxAnchor`, `anchor={ref}` | supprimés : l'ancre suit la boîte des puces |
| `ComboboxValue` en fonction `(valeur) => …` | fonction de l'état : `(etat) => etat.value`, `etat.labels`, `etat.label` |
| `onValueChange(valeur)` | `onValueChange(valeur, details)` |

## autocomplete.tsx (`@ui-sdk/react/autocomplete`)

Parties : `Autocomplete`, `AutocompleteLabel`, `AutocompleteInput`, `AutocompleteTrigger`, `AutocompleteClear`, `AutocompleteContent`, `AutocompleteList`, `AutocompleteItem`, `AutocompleteItemText`, `AutocompleteItemIcon`, `AutocompleteGroup`, `AutocompleteGroupLabel`, `AutocompleteSeparator`, `AutocompleteEmpty`, `AutocompleteStatus`, `AutocompleteItems`, `createAutocompleteController`.

Pour un champ dont la valeur est le texte (recherche avec suggestions, adresse). Même dessin et même composition que le Combobox (`InputGroup` + `AutocompleteClear` « Effacer » + `AutocompleteTrigger` « Afficher les suggestions »). Pas de coche sur les suggestions. `AutocompleteEmpty` dit « Aucune suggestion » par défaut. `onSubmit(texte)` sur Entrée sans suggestion atteinte ; `openOnFocus` + `emptyItems` pour des recherches récentes.

## command.tsx (`@ui-sdk/react/command`)

Parties : `Command`, `CommandInput`, `CommandList`, `CommandEmpty`, `CommandStatus`, `CommandGroup`, `CommandGroupLabel`, `CommandSeparator`, `CommandItem`, `CommandItemText`, `CommandItemIcon`, `CommandShortcut`, `CommandPage`, `CommandItems`, `createCommandController`.

- `CommandInput` : champ de 40 px dans un cadre de champ, loupe à gauche. Le nommer par `aria-label`.
- `CommandList` : 240 px au plus, défile. Nommée « Résultats » par défaut ; passer `aria-label` pour un autre nom (contournement de la bêta, voir plus bas).
- `CommandEmpty` : hors de `CommandList`, toujours dans la page (région annoncée), « Aucun résultat » / « Chargement… » quand rien ne correspond, sans marge sinon.
- `CommandItem` : 40 px, icône dans `CommandItemIcon`, anneau vers l'intérieur sur la commande atteinte. `CommandShortcut` affiche le `shortcut` de la commande.
- Palette ⌘K : composer avec `components/ui/dialog.tsx` :

```tsx
<Dialog open={ouvert} onOpenChange={setOuvert}>
  <DialogTrigger shortcut="mod+k" render={<Button variant="outline" />}>Rechercher <DialogShortcut /></DialogTrigger>
  <DialogContent className="top-1/3 p-0">
    <DialogTitle className="sr-only">Rechercher</DialogTitle>
    <Command onAction={(valeur) => { aller(valeur); setOuvert(false); }}>
      <CommandInput aria-label="Rechercher dans vos formations" placeholder="Rechercher" />
      <CommandEmpty />
      <CommandList>…</CommandList>
    </Command>
  </DialogContent>
</Dialog>
```

Anciens noms → nouveaux :

| Avant | Maintenant |
| --- | --- |
| `Command label="…"` | `aria-label` sur `CommandInput` (et sur `CommandList` si « Résultats » ne convient pas) |
| `shouldFilter={false}` | `filter={false}` (résultats du serveur, ordre gardé) ; avec `status="loading"` |
| `CommandInput value onValueChange` | `query` / `onQueryChange(query, details)` sur `Command` |
| `Command value=""` (rien d'atteint) | `value={null}` ; `value` est la commande atteinte, pas une commande choisie |
| `CommandItem onSelect={() => …}` | inchangé (`onSelect(event)`) ; ou `onAction(valeur)` sur `Command` |
| `CommandGroup heading="…"` | `<CommandGroup><CommandGroupLabel>…</CommandGroupLabel>…</CommandGroup>` |
| coche `data-checked` d'une commande | supprimée (pas d'état coché dans Command) : mettre l'icône soi-même |
| `CommandDialog` | supprimé : `Dialog` + `Command` (ci-dessus) |

## listbox.tsx (`@ui-sdk/react/listbox`)

Parties : `Listbox`, `ListboxItem`, `ListboxItemIcon`, `ListboxItemIndicator`, `ListboxGroup`, `ListboxGroupLabel`, `ListboxSeparator`, `ListboxItems`, `createListboxController`.

Liste de choix toujours visible (pas de fenêtre), un ou plusieurs (`multiple`) : carte de champ, options des listes flottantes, coche à droite d'office, choisie en 500. La nommer (`aria-label` ou `FieldLabel`). À utiliser à la place de tout `role="listbox"` maison.

## pagination.tsx (`@ui-sdk/react/pagination`)

Parties : `Pagination`, `PaginationList`, `PaginationItem`, `PaginationLink`, `PaginationPrevious`, `PaginationNext`, `PaginationFirst`, `PaginationLast`, `PaginationEllipsis`, `createPaginationController`, `paginationRange`.

- `Pagination` : `<nav>` nommé « Pagination » par défaut. `page` / `onPageChange(page, details)`, `pageCount` ou `total` + `pageSize`, `siblings` (1), `boundaries` (1), `getHref` pour des liens.
- `PaginationLink` : numéro en mono, fantôme de 32 px, nommé « Page N » ; courante enfoncée (voile jaune, contour encre à 40 %, `aria-current="page"`).
- `PaginationPrevious` / `Next` / `First` / `Last` : contour de 32 px avec chevron et nom par défaut (« Page précédente », « Page suivante », « Première page », « Dernière page ») ; au bord, éteints à 45 % mais à leur place et focalisables. Un texte passé en enfant remplace l'icône et le nom.
- `PaginationEllipsis` : « … » en encre 3, caché des lecteurs d'écran.
- Au doigt, chaque cible fait 44 px. Pastilles par défaut ; l'admin passe `className="rounded-md"` à chaque lien et étape (coins de 10 px).

Pour l'admin (`components/admin/pagination.tsx`, à réécrire en phase écrans sur ces parties) :

- `getHref` est une fonction : le pied de liste devient un composant client (ou une petite enveloppe client), qui reçoit `page`, `pages` et l'adresse modèle, et passe `render={<Link href="" />}` aux liens (le `href` vient de `getHref`).
- `PaginationList` en fonction : `{({ items }) => …}` ; `items` contient les numéros et `"ellipsis-start"` / `"ellipsis-end"`, clés par l'élément lui-même.
- Le téléphone voulait la courante seule entre la première et la dernière : `siblings={0}` sous 560 px (deux `Pagination` montrées par requête de conteneur, comme aujourd'hui, ou `siblings` lu d'une requête média).
- Le texte « 51 à 100 sur 132 » reste à l'écran, hors de la pagination.

## trigger-menu.tsx (`@ui-sdk/react/trigger-menu`)

Parties : `TriggerMenu`, `TriggerMenuInput`, `TriggerMenuContent`, `TriggerMenuList`, `TriggerMenuItem`, `TriggerMenuItemIcon`, `TriggerMenuGroup`, `TriggerMenuGroupLabel`, `TriggerMenuSeparator`, `TriggerMenuEmpty`, `TriggerMenuStatus`, `TriggerMenuHint`, `TriggerMenuItems`, `createTriggerMenuController`, `textFieldAdapter`.

Usage réel : les mentions « @ » des questions sous les leçons (`components/lecon/commentaires.tsx`, liste maison aujourd'hui, avec `aria-activedescendant` codé à la main).

```tsx
<TriggerMenu triggers={[{ char: "@", items: personnes }]} onSelect={(valeur, details) => …}>
  <TriggerMenuInput aria-label="Votre question" placeholder="…" rows={3} />
  <TriggerMenuStatus />
  <TriggerMenuContent>
    <TriggerMenuEmpty />
    <TriggerMenuList>
      {(etat) => (etat.items as TriggerMenuDataItem[]).map((p) => <TriggerMenuItem key={p.value} value={p.value} label={p.label}>{p.label}</TriggerMenuItem>)}
    </TriggerMenuList>
  </TriggerMenuContent>
</TriggerMenu>
```

- `TriggerMenuInput` : zone de texte du projet (même dessin que `Textarea`) ; `render={<input />}` pour une ligne.
- `TriggerMenuContent` : liste flottante de 16 rem, 240 px au plus, sous la ligne du curseur.
- `TriggerMenuStatus` : caché à l'écran, dit en français le nombre de suggestions et les touches. `TriggerMenuEmpty` : « Aucun résultat » ; le poser garde la liste ouverte quand personne ne correspond.
- L'insertion par défaut écrit `@Libellé ` : le texte enregistré garde le format attendu par `motifMentions` (`lib/validations/commentaires.ts`) si `label` est le nom affiché. Le contrôle de la valeur (`value` du champ) reste celui de l'écran.

## token-input.tsx (`@ui-sdk/react/token-input`)

Parties : `TokenInput`, `TokenInputEditor`, `TokenInputToken`, `TokenInputTokenRemove`, `createTokenInputController`.

Champ de texte mêlé de jetons, dessiné comme une zone de texte ; jetons en pastilles de 24 px (puces du Combobox), sélectionnés sur voile jaune, croix ajoutée d'office dans `TokenInputTokenRemove`. Texte indicatif par `placeholder` (affiché tant que le champ est vide). Les jetons viennent d'un `TriggerMenu` posé dans le `TokenInput`, sans `TriggerMenuInput`. Aucun écran ne l'utilise encore : à envisager pour « tags dans un champ » si plus juste que le Combobox à puces (le Combobox reste le choix quand la valeur est une liste d'options).

## tree.tsx (`@ui-sdk/react/tree`)

Parties : `Tree`, `TreeItem`, `TreeItemLabel`, `TreeItemIndicator`, `TreeItemCheckbox`, `TreeGroup`, `TreeItems`, `createTreeController`, `visibleTreeRows`, `treeFromPaths`.

- Rangées de 36 px aux coins de 10 px, retrait de 16 px par niveau (`--tree-level`), feuilles décalées de la largeur du chevron ; sélectionnée sur voile jaune, `current` en 600 ; anneau vers l'intérieur sur la rangée au clavier.
- `TreeItemIndicator` : chevron par défaut, qui tourne d'un quart à l'ouverture ; à poser dans `TreeItemLabel`. `TreeItemCheckbox` : case de 16 px avec coche ou tiret (`checkable`).
- Annonces d'ouverture et de chargement en français.
- Usage envisagé : programme d'une formation dans l'admin, si la hiérarchie se parcourt au clavier ; `mode="none"` et `current` pour une navigation.

## navigation-menu.tsx et menubar.tsx : non créés

Aucun usage réel dans l'app : pas de navigation à panneaux (les barres latérales sont des listes de liens) ni de barre de menus d'application (la barre de l'éditeur riche est une barre d'outils : `Toolbar`, autre lot). À créer le jour où un écran en a besoin.

## Pièges de la bêta (contournés)

- **`<Link>` depuis un composant serveur** : passé à `render`, il arrive en nœud `react.lazy` que `render` ne sait pas cloner. `renduClonable` (`components/ui/rendu.ts`, du lot fenêtres) le résout ; appliqué dans `MenuTrigger`, `MenuItem`, `PaginationLink` et les étapes. Les autres parties de ce lot n'ont pas de cas connu.
- **Nom de `CommandList`** : UI SDK la nomme par `aria-labelledby` vers le champ, donc par le texte tapé, et cet attribut l'emporte sur `aria-label`. Notre `CommandList` rend un texte caché avec le nom (`aria-label`, « Résultats » par défaut) et pose son propre `aria-labelledby`.
- **Annonces en anglais par défaut** : `annonceListe` et les textes par défaut des parties vides, d'attente, de création, de statut et de l'arbre.
- **Attributs d'état à valeur vide** : toutes nos variantes sont à crochets (`data-[selected]:`) ; la variante shadcn `data-selected:` attend `="true"` et ne marche pas.
- **`data-slot` passé en prop ignoré** : aucune partie de ce lot n'en pose ; les sélecteurs visent les `data-slot` de UI SDK (`menu-item`, `combobox-chips`, `input-group`…).
- **`CommandEmpty` hors de `CommandList`**, toujours dans la page : `empty:p-0` quand il ne dit rien.

## Non vérifié

Rien de ce lot n'a été vu dans un navigateur (décision du coordinateur : en phase fondations, Turbopack refuse toutes les routes tant qu'un écran ne compile pas). Vérifié : `tsc` sans erreur sur ces fichiers, ESLint propre, Prettier. À regarder en phase écrans, à 1440 × 900 et 393 × 852, clair et sombre, clavier et souris :

- si `MenuItem shortcut` affiche déjà les touches seul (alors `<MenuShortcut />` ferait doublon) ;
- si `SelectEmpty`, `ComboboxEmpty`, `AutocompleteEmpty`, `TriggerMenuEmpty` et `CommandEmpty` se montrent et se cachent comme prévu (`data-empty`, `:empty`) ;
- le contournement du nom de `CommandList` (nom lu dans l'arbre d'accessibilité) ;
- l'alignement des éléments sans icône (`in-data-[has-icons]`) : un sous-menu rendu dans la boîte de son parent hérite du `data-has-icons` du parent ;
- le focus de `Tree` (anneau sur la rangée seule, pas sur la branche entière) ;
- la largeur des menus (`w-(--anchor-width) min-w-32` repris de l'ancienne version).
