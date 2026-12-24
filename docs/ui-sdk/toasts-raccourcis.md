# Toasts et raccourcis clavier

Lot de fondations « toasts et raccourcis » (branche `claude/ui-sdk`). Fichiers :

| Fichier | Rôle |
|---|---|
| `components/ui/toast.tsx` | `ToastRegion` (la région habillée, posée une fois dans `app/layout.tsx`), `toastAnnulable`, `useEcarterToasts`, type `DonneesToast` |
| `lib/raccourcis.ts` | écriture des combinaisons (`etapes`, `estSequence`), dessin des touches en français (`touchesAffichees`), `estDansLecteur` |
| `lib/raccourcis-navigation.ts` | touches de navigation (`NAVIGATION_ELEVE`, `NAVIGATION_ADMIN`, `raccourciDuLien`) et de la leçon (`TOUCHES_LECON`), inchangé |
| `components/raccourcis/registre.ts` | `useRaccourci` (séquences, groupes de l'aide, lecteur vidéo), `raccourcisDeLAide`, `GROUPES` |
| `components/raccourcis/avec-raccourci.tsx` | `AvecRaccourci` (infobulle libellé + touches), `Touches`, `usePointeurFin` |
| `components/raccourcis/raccourcis-espace.tsx` | `RaccourcisEspace` (aide « ? », ⌘K listé, « G puis … »), `RaccourciLien`, `ouvrirAideRaccourcis` |
| `components/lecon/raccourcis-lecon.tsx` | Maj+N, Maj+P, G puis F de la leçon, inchangé |

Supprimés : `components/ui/sonner.tsx` et `lib/toast.ts` (façade Sonner). Plus rien n'imite Sonner.

## 1. Toasts

### Afficher un toast

```tsx
import { toast } from "@ui-sdk/react/toast";

toast.success("Offre enregistrée.");
toast.error(r.erreur);
toast.warning("Copie créée, avec des fichiers manquants.", { description: "…" });
```

`toast`, `toast.success`, `.error`, `.warning`, `.info`, `.loading` rendent l'identifiant (chaîne) du toast. La file est partagée par toute l'app, la région de `components/ui/toast.tsx` l'affiche (rien à poser dans un écran). Un toast d'erreur est annoncé tout de suite aux lecteurs d'écran, les autres à la pause suivante (`priority` pour changer).

### Ce qui remplace les options de Sonner

| Sonner (ancien `@/lib/toast`) | UI SDK (`@ui-sdk/react/toast`) |
|---|---|
| `toast(message, { description })` | identique : `description` |
| `action: { label, onClick }` | `action: { label, onAction }`. `onAction(event, details)` ; une promesse rendue garde le toast ouvert et le bouton en attente (`data-pending`), puis le ferme une fois tenue (un rejet le garde). `href` en fait un lien. `dismiss: false` garde le toast après le clic |
| `cancel: { label, onClick }` | `cancel: { label, onCancel }` : second bouton, qui ferme toujours le toast après `onCancel` |
| `duration: 15_000`, `Infinity` | identique. Défaut : **5 s** (Sonner : 4 s), `Infinity` pour `loading` |
| `id: "x"` (chaîne ou nombre) | `id: "x"`, **chaîne seulement** (`String(n)` sinon). Un toast affiché avec ce `id` est mis à jour au lieu d'être doublé |
| `closeButton: true` | `data: { fermeture: true }` : croix dans le coin, dessinée par la région du projet (`DonneesToast`) |
| `icon: <Ban … />` | `data: { icone: <Ban className="size-[18px]" strokeWidth={1.75} /> }` : remplace l'icône du type |
| `onDismiss: () => …` | `onDismiss: ({ reason, cancel }) => …`, appelé à **chaque** fermeture, minuterie comprise. Pour le sens de Sonner (fermeture par l'élève seulement) : `if (reason === "timeout" \|\| reason === "action") return;` (`reason` : `timeout`, `close-press` (croix, bouton `cancel` sans `onCancel`), `swipe`, `escape-key`, `action` (bouton d'action, ou `cancel` avec `onCancel`), `imperative` (`toast.dismiss`)). `cancel()` garde le toast |
| `toast.dismiss(id)`, `toast.dismiss()` | identique |
| `toast.loading(…)` puis `toast.success(…, { id })` | marche toujours (même `id`, le type et le délai suivent le nouvel appel) ; mieux : `toast.promise(promesse, { loading, success, error })`, ou `toast.update(id, { title, type })` qui rend faux si le toast n'est plus là |

Autres options sans équivalent chez Sonner : `dismissible: false` (ni croix, ni Échap, ni balayage), `priority`, `data` (tout ce que la région lit, voir `DonneesToast`).

Exemples de conversion :

```tsx
// Avant
toast.warning("Brouillon non repris.", { id: `brouillon:${cle}`, duration: Infinity, closeButton: true,
  action: { label: "Reprendre", onClick: reprendre }, cancel: { label: "Copier", onClick: copier }, onDismiss: oublier });
// Après
toast.warning("Brouillon non repris.", {
  id: `brouillon:${cle}`,
  duration: Infinity,
  data: { fermeture: true } satisfies DonneesToast,
  action: { label: "Reprendre", onAction: reprendre },
  cancel: { label: "Copier", onCancel: copier },
  onDismiss: ({ reason }) => {
    if (reason !== "timeout" && reason !== "action") oublier();
  },
});

// Avant : const id = toast.loading("Copie…"); … toast.success("Copiée.", { id, action: { label: "Ouvrir", onClick } });
// Après :
toast.promise(dupliquer(), { loading: "Copie…", success: (r) => ({ title: "Copiée.", action: { label: "Ouvrir", onAction: () => ouvrir(r) } }), error: "La copie a échoué." });
```

`import type { DonneesToast } from "@/components/ui/toast"` pour typer `data`.

### Toast annulable

```tsx
import { toastAnnulable } from "@/components/ui/toast";

toastAnnulable("Note supprimée.", () => restaurer(note));
toastAnnulable(message, () => redonner(retires), { description, data: { icone: <Ban className="size-[18px]" strokeWidth={1.75} /> } });
```

`toastAnnulable(message, annuler, options?)` : 10 s, croix de fermeture, action « Annuler » (`libelle` pour un autre mot). `options` : celles de `toast` (UI SDK), sauf `action`. Rend l'identifiant. À utiliser pour toute action qui se défait : suppression, retrait, bascule à effet (publier, activer, mettre en pause). Le message dit ce qui vient de se passer, en une proposition.

### Écart des feuilles et des panneaux

Les toasts ne recouvrent jamais le pied d'un panneau ouvert : un panneau collé à droite les pousse à sa gauche, une feuille du bas (ou une fenêtre ancrée en bas au téléphone) les fait passer en haut. Les fenêtres, alertes et feuilles de `components/ui` s'annoncent seules. Un panneau maison :

```tsx
import { useEcarterToasts } from "@/components/ui/toast";

const panneau = useRef<HTMLElement>(null);
useEcarterToasts(panneau, { cote: "droite", actif: Boolean(selection) }); // cote: "droite" | "bas", seulementEtroit?: boolean
```

Un toast affiché ne saute pas quand le panneau se ferme : il ne bouge que pour laisser la place à un panneau qui s'ouvre.

### La région

`ToastRegion` (layout racine) : en bas à droite, 356 px (toute la largeur sous 600 px), pile repliée qui s'ouvre au survol et au focus, Alt+T (⌥T) pour y aller au clavier et revenir, Échap ferme le toast qui a le focus. Les toasts restent visibles et cliquables au-dessus d'une fenêtre modale (top layer de UI SDK). Props : celles de `ToastRegion` de UI SDK (`side`, `align`, `maxVisible`, `expanded`…), `className` en chaîne.

### Confirmations

`confirm()` de `@ui-sdk/react/alert-dialog` (avec `OverlayHost`) pose une question sans balisage et rend une promesse de booléen. Il ne remplace pas les fenêtres d'alerte du projet tant qu'aucun `AlertDialog` habillé n'écoute son `controller` : voir le lot fenêtres (`docs/ui-sdk/fenetres.md`). Notre `ToastRegion` prend le pas sur celle d'un `OverlayHost` pour la file partagée : poser un `OverlayHost` ne doublerait pas les toasts.

## 2. Raccourcis clavier

Tout passe par les raccourcis partagés de UI SDK (`@ui-sdk/react/shortcuts`). Ce que UI SDK fait seul :

- une lettre ou une touche sans ⌘, Ctrl ou Alt ne part pas dans un champ de saisie (`allowInInput: true` pour passer outre, ex. Échap dans une recherche) ; ⌘S part aussi dans un champ ;
- les raccourcis de la page se taisent quand une fenêtre modale est ouverte ; `layer: ref` en fait un raccourci de la fenêtre ;
- `mod` vaut ⌘ sur Mac et iPad, Ctrl ailleurs ; quand deux déclarations ont les mêmes touches, la plus récente répond (avertissement en développement : déclarer une seule fois par page, même si le bouton est rendu deux fois) ;
- la touche pressée est marquée traitée (`preventDefault`).

### Déclarer un raccourci d'écran

Le cas courant, touche simple, groupe « Cette page » de l'aide :

```tsx
import { useShortcut } from "@ui-sdk/react/shortcuts";

useShortcut("n", () => setOuvert(true), { description: "Nouvelle offre" });
useShortcut("mod+s", enregistrer, { description: "Enregistrer l’étape", when: () => !lectureSeule });
useShortcut(lectureSeule ? null : "mod+s", enregistrer, { description: "Enregistrer l’étape" }); // ou rien du tout
```

`description` est obligatoire pour paraître dans l'aide « ? » (sans elle, le raccourci marche mais n'y est pas). Pas de `useCallback` : la dernière action est appelée.

Un déclencheur qui a sa prop `shortcut` (`DialogTrigger`, `DrawerTrigger`, `PopoverTrigger`, `AlertDialogTrigger`, `MenuTrigger`, `MenuItem`, `CommandItem`) lie la touche lui-même et pose `aria-keyshortcuts` : ne pas doubler avec `useShortcut`. Ces raccourcis n'ont pas de description : pour les lister dans l'aide, `useRaccourci(touches, null, { description })` (ci-dessous). Ex. : `<DialogTrigger shortcut="n">` + `useRaccourci("n", null, { description: "Nouveau live" })`. La palette de recherche lie ⌘K de même (`shortcut="mod+k"` sur son `DialogTrigger`) ; `RaccourcisEspace` liste déjà « Rechercher » dans l'aide.

### useRaccourci : séquences, groupes, lecteur vidéo

`useRaccourci(touches, action, options)` de `@/components/raccourcis/registre`, quand il faut :

- une **séquence** « g a » (G puis A dans la seconde et demie), que UI SDK ne connaît pas ;
- un autre **groupe** de l'aide : `groupe: "Général" | "Aller à" | "Leçon" | "Cette page"` (défaut « Cette page ») ;
- une touche servie **aussi quand le focus est dans le lecteur vidéo** (`dansLecteur: true`). Sans cette option, un raccourci déclaré par `useRaccourci` se tait quand le focus est dans le lecteur, qui a ses touches (k, j, l, f, m, b, <, >, ?, espace, flèches) ;
- un raccourci servi ailleurs mais **listé** dans l'aide : `action` à `null` ;
- `actif: false` : rien de déclaré (lien absent, lecture seule).

Les autres options de `useShortcut` passent (`when`, `allowInInput`, `layer`, `scope`).

```tsx
useRaccourci("t", () => poser(!affichee, true), { description: libelle, groupe: "Leçon", dansLecteur: true });
useRaccourci(touche, () => choisir(valeur), { description: `Onglet ${libelle}`, groupe: "Leçon", actif: rang < 9 });
useRaccourci("j", () => aller(suivante), { description: "Leçon suivante", actif: suivante !== null });
```

Navigation vers une adresse : `<RaccourciLien touches="g f" href={…} libelle="Revenir au programme" groupe="Leçon" avant={…} />` (de `raccourcis-espace.tsx`).

### Montrer la touche

- Infobulle libellé + touches au survol d'un pointeur fin et au focus clavier, `aria-keyshortcuts` sur l'élément : `<AvecRaccourci libelle="Nouvelle offre" touches="n"><Button …/></AvecRaccourci>`. L'enfant transmet ses props et sa ref. Elle repose sur `Tooltip` de `components/ui/tooltip.tsx` (prop `shortcut` pour `aria-keyshortcuts`, rien pour une séquence).
- Touches dessinées ailleurs : `<Touches touches="mod+k" />` (petites touches de l'infobulle) ou `liste` (grandes touches à filet de l'aide). Noms français : Ctrl, Maj, Échap, Entrée ; ⌘, ⇧, ⌥ sur Mac.
- Texte d'un seul tenant (bouton de recherche « ⌘K ») : `const hint = useShortcutHint("mod+k")` → `hint.text` (⌘K ou Ctrl+K, même rendu serveur et client) et `hint.ariaKeyshortcuts`. Hors rendu : `formatShortcut`, `ariaKeyshortcuts`.
- Dans un menu ou une palette, la prop `shortcut` du `MenuItem` / `CommandItem` affiche déjà la touche.

### L'aide « ? »

`RaccourcisEspace` (layouts élève, leçon, admin) déclare ?, ⌘K (listé), et « G puis … ». À l'ouverture (touche ?, ou `ouvrirAideRaccourcis()` depuis un menu), l'aide relève `shortcuts.list()` (ce qui peut partir maintenant, avec une description) et y ajoute les séquences et les raccourcis listés de `useRaccourci`, rangés par groupe dans l'ordre `GROUPES`. Rien à faire de plus dans un écran que donner une `description`.

### Raccourcis existants (mêmes touches qu'avant)

| Touches | Action | Où | Groupe |
|---|---|---|---|
| ? | Aide des raccourcis | espaces | Général |
| ⌘K / Ctrl+K | Rechercher (liée par la palette) | espaces | Général |
| G puis A, G puis L | Accueil, Lives | élève, leçon | Aller à |
| G puis E, F, L, Q | Élèves, Formations, Lives, Questions | admin | Aller à |
| Maj+N, Maj+P | Leçon suivante, précédente (aussi depuis le lecteur) | leçon | Leçon |
| G puis F | Revenir au programme | leçon | Leçon |
| T | Marquer la leçon terminée (aussi depuis le lecteur) | leçon | Leçon |
| 1 à 8 | Onglets de la leçon | leçon | Leçon |
| N | Nouvelle offre, formation, live, Inviter un membre | pages admin | Cette page |
| ⌘S / Ctrl+S | Enregistrer l'étape | offre | Cette page |
| J, K | Leçon suivante, précédente | éditeur de leçon | Cette page |
| Alt+T / ⌥T | Aller aux notifications et revenir | partout (région des toasts) | non listé |

Ce qui change pour les écrans qui avaient leur propre écouteur (`ouvrir-recherche.tsx`, `recherche-admin.tsx`, `entete-lecon.tsx`, `etapes.tsx`) : le remplacer par `useShortcut` (ou la prop `shortcut` du déclencheur), avec une `description`, et retirer la déclaration « listée seulement » qui doublait.

## Non vérifié en vrai (à faire en phase écrans)

Vérifié : `tsc` et `eslint` propres sur les fichiers du lot. Pas encore essayé dans le navigateur (le serveur de dev refusait toutes les routes pendant la phase fondations). À vérifier dès que l'app compile, à 1440 et 393 px, clair et sombre :

- toasts : chaque type, pile et survol, croix (`data.fermeture`), icône (`data.icone`), annulable 10 s, toast au-dessus d'une fenêtre modale, visible et cliquable ; écart d'un panneau de droite et d'une feuille du bas ;
- `toast.error(…, { id })` qui remplace un `toast.loading` : le délai repasse-t-il bien de `Infinity` à 5 s ;
- `onDismiss` : raison donnée par le bouton `cancel` avec `onCancel` (`action` attendu) et sans (`close-press` attendu) ;
- raccourcis : « 1 » sur un clavier AZERTY (la touche produit « & ») ; « ? » (Maj selon le clavier) ; une touche que le lecteur traite (`preventDefault` dans son `onKeyDown`) ne doit pas déclencher aussi un `useShortcut` de la page ; séquence « G puis A » (l'écouteur de suivi est posé en capture sur `window` à l'import de `registre.ts`, avant celui de UI SDK : à confirmer) ; `shortcuts.list()` qui écarte bien la seconde touche d'une séquence ; `aria-keyshortcuts` posé par `Tooltip shortcut` même quand l'infobulle est `disabled` (au doigt) ; touches des déclencheurs (`DialogTrigger shortcut`) absentes de l'aide faute de description.
