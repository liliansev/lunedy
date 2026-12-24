# Interface sur UI SDK : le contrat

L'interface est écrite comme si UI SDK (`@ui-sdk/react`, `@ui-sdk/core`, 0.1.0-beta.1) avait toujours été sa seule base. Aucune couche de compatibilité avec base-ui, shadcn, Sonner ou cmdk : les écrans parlent directement l'API de UI SDK. L'apparence, elle, ne change pas : les jetons de `app/globals.css` font foi.

Documentation à jour, livrée avec le paquet : `node_modules/@ui-sdk/react/docs/llms.txt` (index), puis seulement les pages utiles (`docs/components/<nom>.md`, `docs/hooks/*.md`, `parts-and-composition.md`, `popups.md`, `state-and-events.md`, `forms.md`, `lists-and-menus.md`, `styling-and-animation.md`, `server-rendering.md`). Ne jamais lire `dist/*.js` ; la doc et les `.d.ts` font foi, un doute se tranche par un petit essai.

**Tout le catalogue :** chaque besoin couvert par un composant ou un comportement de UI SDK passe par lui, quitte à le redessiner entièrement en CSS pour garder notre apparence. Pistes déjà repérées : mentions « @ » dans les questions → Trigger Menu ; réordonner modules et leçons du constructeur → `createReorder` ; programme (modules > leçons) → Accordion côté élève, Tree si une hiérarchie se parcourt au clavier côté admin ; champs de recherche avec suggestions → Autocomplete ; « À découvrir » qui défile → Carousel ; panneaux redimensionnables → Resizable ; défilement stylé → Scroll Area ; couverture recadrée → Image Cropper ; saisie de tags dans un champ → Token Input si plus juste que le Combobox à puces.

## 1. `components/ui` : les parties de UI SDK, habillées

- Un fichier par entrée de UI SDK, du même nom : `components/ui/menu.tsx` pour `@ui-sdk/react/menu`, `drawer.tsx`, `select.tsx`, `segmented-control.tsx`, `toast.tsx`… Les anciens fichiers aux noms shadcn (`dropdown-menu`, `sheet`, `sonner`, `radio-group`, `toggle-group`) disparaissent.
- Chaque fichier exporte les parties sous **les noms de UI SDK** (`Menu`, `MenuTrigger`, `MenuContent`, `MenuItem`…), avec **les props de UI SDK** telles quelles (`ComponentProps<typeof Partie>`), et n'ajoute que le style du projet :
  ```tsx
  function MenuContent({ className, ...props }: ComponentProps<typeof Base.MenuContent>) {
    return <Base.MenuContent className={cn(CONTENU_FLOTTANT, typeof className === "string" ? className : undefined)} {...props} />;
  }
  ```
  `className` peut être une fonction de l'état dans UI SDK : un habillage qui fusionne des classes la restreint à une chaîne et le dit dans son type.
- Interdit dans `components/ui` : traduire une prop d'une ancienne bibliothèque, accepter deux formes d'une même prop, imiter un ancien comportement. Permis : des variantes de style (`cva` : `variant`, `size`), des valeurs par défaut propres au projet (libellés et annonces en français, `locale="fr-FR"`), et le contournement d'un défaut avéré de la bêta, en une ligne de commentaire commençant par `Bêta UI SDK :`.
- Les composants qui ne sont que du balisage stylé et que UI SDK ne fournit pas restent tels quels : `card`, `badge`, `alert`, `skeleton`, `table`, `kbd`, `spinner`, `input-group`, `chart`.
- Chaque lot de fondations écrit `docs/ui-sdk/<lot>.md` : pour chaque fichier, les parties exportées, les variantes, les défauts du projet, et ce qu'un écran doit savoir (ex. : Entrée sur un `MenuItem` déclenche `onSelect`, pas `onClick`).

## 2. Les écrans

- Ils importent depuis `@/components/ui/<entrée>` et écrivent l'API de UI SDK : `onValueChange(value, details)`, `onOpenChange(open, details)` avec `details.reason` et `details.cancel()`, `onSelect` sur les éléments de menu, `initialFocus` et `finalFocus` aux formes de UI SDK (`"auto"`, `"content"`, `"none"`, sélecteur, élément, fonction qui rend un élément), placement (`side`, `align`, `sideOffset`) sur la partie contenu, `render` pour changer d'élément (jamais `as`).
- Popups dans la top layer du navigateur : pas de Portal ni de Positioner. Une fenêtre qui contient un formulaire ne se pose pas dans un autre `<form>` (sinon `container`). Ne pas poser de popup dans une carte ou un lien cliquable.
- **Ne rien refaire à la main de ce que UI SDK fournit** : pas de `role="listbox|menu|tablist|slider|radiogroup|toolbar|tree|switch|option|tab|dialog|combobox"` maison, pas de navigation aux flèches codée à la main quand un composant ou un comportement la donne. Remplacer aussi les contrôles natifs par le composant UI SDK quand il existe : `<select>` → `Select`, `type="number"` → `NumberInput`, dates et heures → `DateInput` / `TimeInput` / `DatePicker`, `type="file"` → `FileInput`, curseur → `Slider`, pagination → `Pagination`, grille de calendrier → `Calendar`, contrôle segmenté maison → `SegmentedControl`, sections repliables en série → `Accordion`. Si le remplacement ferait perdre un comportement réel (ex. : un `<input type="file">` caché pour un glisser-déposer), le dire en commentaire d'une ligne et garder le natif.
- Toasts : `import { toast } from "@ui-sdk/react/toast"` directement ; la région et les aides du projet (toast annulable, écart des feuilles) sont dans `components/ui/toast.tsx`. Raccourcis clavier : `useShortcut` / `useShortcutHint` de `@ui-sdk/react/shortcuts` et la prop `shortcut` des déclencheurs qui l'acceptent (voir `docs/ui-sdk/toasts-raccourcis.md`).
- Nommer chaque contrôle (partie titre ou label, sinon `aria-label`). Clés de listes par identifiant, jamais par index.
- Attributs d'état : ceux de la section Styling de chaque composant (`data-open`, `data-checked`, `data-highlighted`…), avec une valeur vide : pour une variante Tailwind, `data-[selected]:` plutôt que `data-selected:` (la variante shadcn attend `="true"`).

## 3. Règles du projet (rappel)

TypeScript strict, jamais `any` (→ `unknown`), Tailwind seulement, jetons existants, icônes Lucide `strokeWidth={1.75}` ou `components/icones.tsx`, commentaires en français et rares, aucun tiret cadratin, Prettier `--print-width 160`. Textes en français, vouvoiement. Pas de nouvelle dépendance, pas d'infrastructure de tests (Playwright interdit) : la vérification se fait dans agent-browser.

## 4. Pièges relevés pendant la réécriture (bêta 0.1.0-beta.1)

- Un élément passé à `render` depuis un composant serveur (`<Link>`, et même `<ol />` ou `<li />`) arrive en nœud paresseux : « Element type is invalid » au rendu serveur. Chaque habillage qui peut recevoir un `render` d'un composant serveur le passe par `renduClonable` (`components/ui/rendu.ts`).
- `render={<Link href="" />}` sur une partie de `Pagination` écrase le `href` calculé : passer une fonction `render` (voir `components/admin/pagination-liens.tsx`).
- `Combobox` avec `items` et des `ComboboxItem` rendus par l'écran : rendre depuis `etat.items` (l'état filtré), sinon la frappe ne filtre rien.
- `TriggerMenuInput` : l'événement qui ouvre la liste n'arrive pas à React ; le champ reste non contrôlé (voir `components/lecon/commentaires.tsx`).
- `useShortcut` appelle `preventDefault` avant le gestionnaire (`event.defaultPrevented` y est toujours vrai) et ignore les événements clavier synthétiques : pour tester un raccourci dans agent-browser, une vraie touche (`press`), pas un `KeyboardEvent` envoyé par `eval`.
- Le champ caché de `Switch`, `Checkbox` et `Radio` est en `position: absolute` : dans un conteneur qui défile, poser `relative` sur ce conteneur.
- Un `NumberInput` ramène la valeur dans ses bornes au lieu d'afficher une erreur.
- Annonces, messages de validation des dates et libellés par défaut en anglais : les habillages les mettent en français ; tout nouveau composant aussi.
- Turbopack en développement refuse toutes les routes tant qu'un seul module ne compile pas (chemin ou export manquant).
