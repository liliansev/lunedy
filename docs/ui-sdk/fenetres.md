# Lot « fenêtres » : dialog, drawer, alert-dialog, popover, tooltip, hover-card

Fichiers : `components/ui/dialog.tsx`, `drawer.tsx` (remplace `sheet.tsx`, supprimé), `alert-dialog.tsx`, `popover.tsx`, `tooltip.tsx`, `hover-card.tsx`, et l'aide `components/ui/rendu.ts`. Chaque partie garde le nom et les props de UI SDK (`@ui-sdk/react/<entrée>`) ; `className` y est une chaîne (les habillages fusionnent des classes), jamais une fonction de l'état. Doc de référence : `node_modules/@ui-sdk/react/docs/components/<entrée>.md`.

## Défauts du projet, communs

- **Conteneur.** `Dialog`, `AlertDialog` et `Drawer` se rendent dans `<body>` (prop `container` de la racine, posée par `useConteneurFenetre`). Raison : une fenêtre est presque toujours un formulaire, et elle ne doit ni se poser dans un `<form>` de la page (formulaires imbriqués), ni prendre le thème d'une scène `.dark` locale (lecteur, carte « Reprendre », toile des automatisations) : une fenêtre est toujours sur papier, au thème de la page. Passer `container={element}` pour la mettre ailleurs. Pendant le rendu serveur et l'hydratation, `container` vaut `null` (rien n'est ouvert à ce moment-là).
- `Popover`, `Tooltip` et `HoverCard` restent **sur place** (défaut de UI SDK, couche du dessus) : sous une scène `.dark`, ils en prennent le thème, ce qui est voulu (menus du lecteur). Une popover qui contient un `<form>` dans un autre `<form>` : lui passer `container`.
- **Voile.** Posé par la racine (`Dialog`, `AlertDialog`, `Drawer`) : aucun écran n'écrit de partie Backdrop. `modal={false}` le retire.
- **Annonce d'action.** `pendingAnnouncement` vaut « Action en cours… » (lu quand l'`action` d'une partie Close dure plus d'une seconde).
- **Focus.** Ceux de UI SDK : à l'ouverture `initialFocus="auto"` (premier élément focalisable ; au doigt, la fenêtre elle-même, sans clavier d'iOS), au retour le déclencheur. Formes : `"auto"`, `"content"`, `"none"`, sélecteur CSS, élément, fonction qui rend un élément. `finalFocus` accepte aussi `"trigger"`. Plus de booléen, plus de référence (`ref`), plus de fonction qui reçoit le geste.
- **Clavier virtuel.** Au téléphone, une fenêtre se pose sur le clavier grâce aux variables de UI SDK (`--keyboard-inset`, `--visual-viewport-height`, `data-keyboard`) : `useSuiviClavier` et `--clavier` n'existent plus. Le tiroir monte seul au-dessus du clavier.
- **Toasts.** Fenêtre et alerte s'annoncent à `useEcarterToasts` (`components/ui/toast.tsx`) au téléphone (côté bas) ; un tiroir de droite ou du bas s'annonce toujours ; un tiroir de gauche ou du haut, non.
- **`render` et composants serveur.** Les déclencheurs et les parties Close passent `render` par `renduClonable` (`components/ui/rendu.ts`) : un `<Link>` créé dans un composant serveur arrive en nœud paresseux que UI SDK ne sait pas cloner (défaut de la bêta). Même type en entrée et en sortie. Les autres lots peuvent l'importer.
- Attributs d'état en variantes à crochets : `data-[open]:`, `data-[starting-style]:`, `data-[side=left]:`.

## dialog.tsx

Parties : `Dialog`, `DialogTrigger`, `DialogContent`, `DialogTitle`, `DialogDescription`, `DialogClose`, `DialogShortcut`, `createDialogController` (UI SDK) ; `DialogCloseIcon` (croix « Fermer », bouton fantôme en haut à droite), `DialogHeader`, `DialogBody` (défile), `DialogFooter` (papier gris, filet) : balisage du projet.

Apparence : 560 px (`className="w-[…]"` pour changer), coins de 22 px, ombre flottante, grille en-tête / corps qui défile / pied ; au téléphone ancrée en bas, pleine largeur. Exportés pour les autres fichiers : `VOILE_FENETRE`, `PLACEMENT_FENETRE`, `PIED_FENETRE`, `CROIX_FERMETURE`, `ANNONCE_ACTION`, `useConteneurFenetre`, le type `SansClasseFonction`.

```tsx
<Dialog open={ouvert} onOpenChange={(open, details) => setOuvert(open)}>
  <DialogTrigger render={<Button variant="outline" />}>Renommer</DialogTrigger>
  <DialogContent initialFocus="#nom">
    <form onSubmit={enregistrer} className="contents">
      <DialogHeader>
        <DialogTitle>Renommer</DialogTitle>
        <DialogDescription>…</DialogDescription>
      </DialogHeader>
      <DialogBody>…</DialogBody>
      <DialogFooter>
        <DialogClose render={<Button variant="ghost" />}>Annuler</DialogClose>
        <Button type="submit">Enregistrer</Button>
      </DialogFooter>
    </form>
    <DialogCloseIcon />
  </DialogContent>
</Dialog>
```

Un `<form>` qui enveloppe en-tête, corps et pied prend `className="contents"` pour ne pas casser la grille. `<form method="dialog">` ferme la fenêtre à l'envoi valide (la `value` du bouton devient `details.returnValue`).

## alert-dialog.tsx

Parties : `AlertDialog`, `AlertDialogTrigger`, `AlertDialogContent`, `AlertDialogTitle`, `AlertDialogDescription`, `AlertDialogClose`, `AlertDialogShortcut`, `createAlertDialogController`, `createConfirm` (UI SDK) ; `AlertDialogHeader`, `AlertDialogBody`, `AlertDialogFooter`, `AlertDialogMedia` (`ton="erreur"` par défaut, ou `"neutre"`) : balisage du projet.

460 px, même placement que la fenêtre. Toujours modale, jamais fermée par le voile. Chaque réponse est une `AlertDialogClose` ; celle qui agit porte `value="confirm"` et son `action` : une promesse rendue garde la fenêtre ouverte (le bouton reçoit `aria-busy` et `data-pending`), un rejet la laisse ouverte avec l'erreur dans l'état de la partie.

```tsx
<AlertDialogFooter>
  <AlertDialogClose render={<Button variant="ghost" />}>Annuler</AlertDialogClose>
  <AlertDialogClose value="confirm" action={() => supprimer(id)} render={<Button variant="destructive" />}>
    Supprimer
  </AlertDialogClose>
</AlertDialogFooter>
```

## drawer.tsx

Parties : `Drawer`, `DrawerTrigger`, `DrawerContent`, `DrawerTitle`, `DrawerDescription`, `DrawerClose`, `DrawerHandle` (barre grise, « Redimensionner »), `DrawerShortcut`, `DrawerOutlet`, `createDrawerController` (UI SDK) ; `DrawerCloseIcon`, `DrawerHeader`, `DrawerBody` (défile), `DrawerFooter` : balisage du projet.

Le côté se choisit sur la **racine** : `<Drawer side="left">` (`top`, `right`, `bottom`, `left`, `start`, `end` ; en bas si rien). Le tiroir se place, se glisse et se ferme seul au glissé vers son bord (doigt, souris, stylet) ; ne jamais lui donner de position ni de `translate`. Gauche et droite : `min(24rem, 85vw)`, pleine hauteur ; haut et bas : pleine largeur, bord libre arrondi de 22 px, barre d'accueil respectée. Crans : `snapPoints`, `defaultSnapPoint`, `modalAbove` (page utilisable sous un cran). Le contenu reçoit `data-side`, `data-dragging`, `data-expanded`.

## popover.tsx

Parties : `Popover`, `PopoverTrigger`, `PopoverContent` (`sideOffset` 4 par défaut), `PopoverTitle`, `PopoverDescription`, `PopoverClose`, `PopoverShortcut`, `createPopoverController` (UI SDK) ; `PopoverHeader` (balisage). Carte flottante 288 px (`CARTE_FLOTTANTE`, exportée), apparition des menus (`APPARITION_FLOTTANTE` de `menu.tsx`). Utiles : `openOnHover`, `modal`, `presentation="auto"` (feuille au téléphone tactile), `anchor`, `dismissible` et `onDismissAttempt`.

## tooltip.tsx

Parties : `Tooltip` (`delay` de 500 ms par défaut, 600 dans UI SDK), `TooltipTrigger`, `TooltipContent` (flèche incluse, `sideOffset` 6), `TooltipShortcut` (touches, cachées aux lecteurs d'écran), `createTooltipController`. **Plus de `TooltipProvider`** : UI SDK groupe les info-bulles seul (la voisine s'ouvre aussitôt, `data-instant`). Utiles : `shortcut="mod+s"` sur la racine avec `<TooltipShortcut />` dans le contenu (n'attache pas la touche), `toggleable` pour un bouton « i » au doigt, `closeOnPress={false}`, `type="label" | "description"`, `disabled`.

## hover-card.tsx

Parties : `HoverCard`, `HoverCardTrigger`, `HoverCardContent` (carte flottante de 256 px, `sideOffset` 6), `createHoverCardController`. Le déclencheur est un `<a href>` ; pour un bouton (repère de la frise vidéo qui déplace la lecture) : `render={<button type="button" />}`. 600 ms avant l'ouverture, 300 ms avant la fermeture, ouverte aussi par un focus clavier prolongé, jamais au doigt : rien d'indispensable dedans. Une carte pour plusieurs déclencheurs : `createHoverCardController()` et `payload`.

## Correspondances pour les écrans

| Ancien (shadcn, base-ui) | Maintenant |
| --- | --- |
| `@/components/ui/sheet`, `Sheet*` | `@/components/ui/drawer`, `Drawer*` |
| `<SheetContent side="left">` | `<Drawer side="left">` (sur la racine) |
| `SheetOverlay`, `DialogOverlay`, `AlertDialogOverlay`, `*Portal` | rien : voile posé par la racine, pas de portail |
| `showCloseButton` (vrai par défaut) | `<DialogCloseIcon />` ou `<DrawerCloseIcon />` à poser dans le contenu ; sans, pas de croix |
| `showCloseButton={false}` | ne pas poser de croix |
| `[&>[data-slot=sheet-close]]:top-5` | `<DrawerCloseIcon className="top-5" />` |
| `SheetHeader`, `SheetFooter` | `DrawerHeader`, `DrawerFooter` (et `DrawerBody`) |
| `AlertDialogCancel` | `<AlertDialogClose render={<Button variant="ghost" />}>` |
| `AlertDialogAction onClick={…}` | `<AlertDialogClose value="confirm" action={…} render={<Button variant="destructive" />}>` ; pour un bouton qui ne ferme pas, un `Button` ordinaire |
| `initialFocus={true}` / `{false}` | `"auto"` / `"none"` |
| `initialFocus={ref}` | `initialFocus={() => ref.current}` |
| `initialFocus={(type) => …}`, `focusOuverture`, `TypeInteraction` | rien : UI SDK focalise déjà la fenêtre au doigt et le premier champ au clavier et à la souris |
| `finalFocus={true}` / `{false}` | `"trigger"` (le défaut) / `"none"` |
| fonction de `finalFocus` qui rend `true` ou `false` | rendre un élément (ou `null`), sinon passer `"trigger"` ou `"none"` |
| `TooltipProvider` | supprimé (`delay` par info-bulle si besoin) |
| `useSuiviClavier`, `--clavier`, `--hauteur-visible`, `--bas-sur` | `--keyboard-inset`, `--visual-viewport-height`, `data-[keyboard]` (posés par UI SDK sur le contenu) |
| `useEcarterToasts` de `@/components/ui/sonner` | de `@/components/ui/toast` (même signature) |
| `onOpenChange(open)` | `onOpenChange(open, details)` : `details.reason` (`escape-key`, `outside-press`, `close-press`, `swipe`…), `details.cancel()`, `details.returnValue` |
| fermeture refusée à la main | `dismissible={false}` et `onDismissAttempt` |
| `onOpenChangeComplete` | même nom, après l'animation |
| plusieurs déclencheurs d'une même fenêtre (une par ligne) | `createDialogController()` + `controller` sur la racine et les déclencheurs, `payload` |

À savoir aussi : `DialogClose`, `DrawerClose`, `PopoverClose` ne sont pas stylés (les habiller par `render={<Button … />}`). Une popup ne se pose pas dans une carte ou un lien cliquable : ses clics remontent à travers eux.
