# Lot « saisie » : boutons, champs, choix, nombres, fichiers, dates

Fichiers de `components/ui` : `button`, `input`, `textarea`, `label`, `field`, `checkbox`, `switch`, `radio` (remplace `radio-group`, supprimé), `number-input`, `file-input`, `date-input`, `time-input`, `calendar`, `date-picker`, et `input-group` (balisage du projet). Chaque partie prend les props de UI SDK telles quelles ; `className` est une chaîne seulement (fusionnée avec le style du projet). Les pages de référence sont dans `node_modules/@ui-sdk/react/docs/components/<nom>.md`.

État : `tsc` et `eslint` propres sur ces fichiers ; **rien n'a été vu dans le navigateur** (les écrans ne compilent pas pendant la phase fondations). La phase écrans doit vérifier en vrai, en premier : la largeur des segments de DateInput et TimeInput (`field-sizing-content`), le rendu du calendrier et des plages, le halo de focus des boîtes (NumberInputGroup, DateInput, InputGroup du DatePicker), l'attente des boutons, `autoResize` de Textarea avec `rows`, et la traduction des messages de FieldError.

## Règles communes

- **Formulaires** : tout contrôle prend un `name` (ou celui de son `Field`) et part avec le formulaire, Select, NumberInput, DateInput, DatePicker et FileInput compris (champ caché qui envoie la valeur brute : nombre `1234.5`, date ISO). `required`, `disabled`, `readOnly`, `form` comme en natif.
- **Champs nommés par le Field** : `FieldLabel`, `FieldDescription`, `FieldExemple` et `FieldError` se relient seuls au contrôle (id, `for`, `aria-labelledby`, `aria-describedby`, `aria-invalid`). Plus d'`id` ni d'`aria-describedby` posés à la main (`decrit(...)`, `id="…-erreur"` disparaissent).
- **Attributs d'état** à valeur vide : `data-[checked]:`, `data-[disabled]:`, `data-[invalid]:` (pas `data-checked:` ni `data-[disabled=true]`).
- **Contrôles de l'admin à 10 px** : passer `className="rounded-md"` (comme `components/admin/controles.tsx`) sur `Input`, `Textarea`, `NumberInputGroup`, `DateInput`, `TimeInput` et l'`InputGroup` d'un DatePicker composé à la main. `controles.tsx` n'enveloppe aujourd'hui que Button, Input et Textarea.

## button.tsx

Exports : `Button`, `buttonVariants`.
- Variantes (`cva`, inchangées) : `variant` `default | outline | secondary | ghost | destructive | link | jaune | scene` ; `size` `default | xs | sm | lg | icon | icon-xs | icon-sm | icon-lg`. `buttonVariants({ variant, size })` habille un lien (`<Link className={buttonVariants(...)}>`) ou une autre partie (déclencheurs de UI SDK).
- API de UI SDK : `type` vaut `"button"` par défaut (mettre `type="submit"` pour envoyer) ; `onClick(event, { source })` ; un lien par `render={<Link href="…" />}`, jamais `as` ni `asChild`.
- **Attente** : un `onClick` qui rend une promesse met le bouton en attente (aria-busy, aria-disabled, `data-pending`, presses ignorées) jusqu'à son issue ; l'anneau de 14 px remplace l'icône, l'annonce est « Chargement » (`pendingAnnouncement` pour une autre, en français). Pour une attente que le bouton ne suit pas (soumission d'un formulaire React Hook Form), la prop du projet `chargement={isSubmitting}` donne le même dessin et le même comportement.
- `disabled` : action impossible (45 %). `focusableWhenDisabled` la garde dans la tabulation (pour un `aria-describedby` qui dit pourquoi).
- `state.error` (fonction `render`) porte l'erreur d'un `onClick` qui a échoué.

## input.tsx

Export : `Input` (et `CHAMP`, les classes du champ, pour une boîte du projet).
- `value` / `defaultValue` en **chaîne** ; `onValueChange(value, details)` (raisons `input-change`, `clear-press`, `reset`, `imperative`) ; `onChange` natif et `{...register("x")}` de React Hook Form marchent toujours. Un nombre se convertit à l'appel (`String(n)`), ou mieux : `NumberInput`.
- Filtrer la frappe : `details.cancel()` dans `onValueChange`.
- `type="number"`, `"date"`, `"datetime-local"`, `"time"`, `"file"` : interdits, voir NumberInput, DateInput, TimeInput, DatePicker, FileInput.
- Bouton d'effacement : `InputClear` d'UI SDK n'est pas habillé ici (pas d'usage) ; à ajouter dans ce fichier au premier besoin.

## textarea.tsx

Export : `Textarea`.
- Même API texte qu'Input, plus `autoResize` (**actif par défaut** : la zone suit son texte, bornée par `min-h-*` / `max-h-*` ; `autoResize={false}` pour une hauteur fixe), `onSubmit(value, details)` et `submitShortcut` (`"enter"` ou `"mod+enter"`) pour envoyer au clavier (remplace un `onKeyDown` qui guettait ⌘ Entrée).
- `field-sizing-content` n'est plus posé : `autoResize` le remplace (à vérifier avec `rows`).

## label.tsx

Export : `Label` (et `LIBELLE`, ses classes). Label d'UI SDK : nomme n'importe quel contrôle par `htmlFor` (même un RadioGroup ou un Slider, qui reçoivent le focus au clic), ou le contrôle posé dedans (`<Label><Checkbox value="x" />Texte</Label>`). Dans un Field, utiliser `FieldLabel`.

## field.tsx

Exports : `Field`, `FieldLabel`, `FieldDescription`, `FieldExemple`, `FieldError`, `FieldControl`, `FieldSet`, `FieldLegend`, `FieldGroup`, `FieldContent`. `FieldTitle` et `FieldSeparator` (sans usage) disparaissent.
- `Field` (UI SDK) : `name` (nom d'envoi du contrôle qui n'en a pas), `disabled`, `invalid` ; variante du projet `orientation` `vertical` (défaut) ou `horizontal` (case ou interrupteur, puis `FieldLabel`, ou `FieldContent` pour libellé et description empilés). Le Field rend une `div` ; `data-invalid`, `data-disabled`, `data-required` sur chaque partie.
- **Erreur de validation** : rien à faire pour les contraintes natives (`required`, `type="email"`, `pattern`, `min`) : l'erreur apparaît après une tentative d'envoi, se met à jour à la frappe, et le premier contrôle invalide prend le focus. `<FieldError />` sans enfants montre le message du navigateur ; `<FieldError match="valueMissing">Saisissez…</FieldError>` pour un message à soi par problème.
- **Erreur de l'application** (React Hook Form avec `noValidate`, serveur) : `<Field invalid={errors.titre ? true : undefined}>` (jamais `false`, qui masquerait la validation du navigateur) et `<FieldError match>{errors.titre?.message}</FieldError>`. Avec `noValidate` sur le formulaire, ce sont les seules erreurs.
- `FieldError` reste **dans** son Field (hors d'un Field, il ne sait pas quand se montrer).
- `FieldError` sans enfants traduit les messages qu'UI SDK écrit en anglais (« Enter a valid date. », « This date isn't available. », « Value must be … or later. ») ; contournement commenté `Bêta UI SDK :`.
- `FieldExemple` : une `FieldDescription` précédée de « Ex. : » (règle des textes indicatifs) ; le contrôle la lit avec son nom.
- `FieldLegend` : variante `legend` (16 px 500) ou `label` (dessin d'un libellé). `FieldSet` est un `fieldset` natif (`disabled` désactive tout dedans) ; sa légende nomme un CheckboxGroup ou un RadioGroup posé dedans.
- `FieldControl` : contrôle natif relié au Field, à éviter (invisible des agents) ; préférer les composants de UI SDK.

Correspondances : `<Field data-invalid={…}>` → `<Field invalid={… ? true : undefined}>` ; `<FieldLabel htmlFor="x">` + `<Input id="x" aria-invalid aria-describedby>` → `<FieldLabel>` + `<Input>` sans id ; `<FieldError id="…">{message}</FieldError>` conditionnel → `<FieldError match>{message}</FieldError>` dans un Field `invalid` ; `FieldError errors={[...]}` → plus de prop `errors`, un `FieldError` par message.

## checkbox.tsx

Exports : `Checkbox`, `CheckboxIndicator`, `CheckboxGroup`.
- `checked` / `defaultChecked` : `true | false | "indeterminate"` (`CheckedState`) ; **`onCheckedChange(checked, details)` reçoit aussi `"indeterminate"`** : comparer `checked === true`. Plus de prop `indeterminate` : passer `checked="indeterminate"`. Case « tout cocher » d'un groupe : `<Checkbox parent />` dans un `CheckboxGroup`.
- `value` : ce qu'envoie la case cochée (`name=value`). Sans enfants, la case dessine sa coche (`CheckboxIndicator`).
- `CheckboxGroup` : `value` / `defaultValue` en tableau, `onValueChange(values, details)`, `name` commun ; nommé par un `FieldSet` et sa légende, ou par un `Field` et son `FieldLabel`.
- Libellé cliquable : `<Label><Checkbox />Texte</Label>`, ou `Field orientation="horizontal"` + `FieldLabel`.

## switch.tsx

Exports : `Switch`, `SwitchThumb` (posé d'office). `checked: boolean`, `onCheckedChange(checked, details)` (raisons `press`, `reset`…), `name`, `value`. Inchangé côté écran sauf `details` en second argument.

## radio.tsx

Exports : `RadioGroup`, `Radio`, `RadioIndicator` (non dessiné : le point est le contour épaissi).
- **`RadioGroup` / `RadioGroupItem` (radio-group.tsx) → `RadioGroup` / `Radio` (radio.tsx).**
- `value` / `defaultValue` : `string | null`, `onValueChange(value, details)` reçoit `null` si rien n'est coché : `(v) => v && field.onChange(v)`. Générique : `<RadioGroup<"mensuel" | "annuel">>`. `loop` pour boucler aux flèches.
- Une tabulation pour tout le groupe, flèches entre les choix (rien à coder). Le groupe est nommé par son `FieldLabel` ou une légende ; chaque radio par son `<Label>` (radio posé dedans).

## number-input.tsx

Exports : `NumberInput`, `NumberInputGroup`, `NumberInputControl`, `NumberInputDecrement`, `NumberInputIncrement`, `NumberInputScrubArea`, `NumberInputScrubAreaCursor`.
- Remplace `<Input type="number">`. Composition :
  ```tsx
  <Field name="places">
    <FieldLabel>Places</FieldLabel>
    <NumberInput min={1} max={200} defaultValue={20}>
      <NumberInputGroup className="w-40">
        <NumberInputDecrement />
        <NumberInputControl />
        <NumberInputIncrement />
      </NumberInputGroup>
    </NumberInput>
  </Field>
  ```
  Sans boutons : `NumberInputGroup` avec seulement `NumberInputControl`.
- Défauts du projet : `locale="fr-FR"` (virgule décimale) ; boutons − et + nommés « Diminuer » / « Augmenter », hors tabulation (les flèches du champ font pareil).
- Valeur **numérique** `number | null` (vide = `null`) : `onValueChange(value, details)` pendant la saisie et à chaque pas, `onValueCommit(value, details)` à la fin d'une interaction (pour enregistrer). Plus de `Number(e.target.value)`.
- `step`, `largeStep` (Maj, Page ↑↓), `smallStep` (Alt), `format` (options `Intl.NumberFormat` : `{ style: "percent" }` montre 0,25 en « 25 % » ; argent : `{ style: "currency", currency: "EUR" }` et `step={0.01}`). Une valeur hors bornes est ramenée aux bornes à la validation.
- Avec React Hook Form : `Controller` et `value={field.value} onValueChange={field.onChange}`.

## file-input.tsx

Exports : `FileInput`, `FileInputTrigger`, `FileInputDropzone`, `FileInputList`, `FileInputItem`, `FileInputItemRemove`.
- Remplace `<input type="file">` et les zones de dépôt maison : choisir, déposer, coller ; `accept`, `maxSize`, `minSize`, `maxFiles`, `multiple`, `validate(file)` ; refus dans `onReject(rejetes, details)` (raisons `file-type`, `file-too-large`, `file-too-small`, `too-many-files`). `value: File[]`, `onValueChange(files, details)` avec `details.added`, `removed`, `rejected`. Contrôleur `createFileInputController()` pour ouvrir le sélecteur depuis ailleurs.
- `FileInputTrigger` : variantes de `buttonVariants` (`variant="outline"`, `size="default"` par défaut). Dans un Field, le libellé du champ le nomme.
- `FileInputDropzone` : filet pointillé, voile jaune au survol de fichiers (`data-[dragging]`), erreur s'ils seront refusés (`data-[drag-reject]`). Toujours un `FileInputTrigger` dedans. Coller depuis une zone de texte : `pasteTarget`.
- `FileInputItem` : enfants en fonction `({ file, index }) => …` ; `FileInputItemRemove` (croix) se nomme seul « Retirer <nom du fichier> ».
- Annonces en français (« 2 fichiers ajoutés. », « photo.png retiré. »), prop `announcement`.
- Tailles : `formatFileSize(octets, "fr-FR")` de `@ui-sdk/react/file-input` (« 1,2 Mo »).
- L'envoi au serveur reste à l'écran (lire `value`, ou `name` + FormData).

## date-input.tsx et time-input.tsx

Exports : `DateInput`, `DateInputSegment` (et `CHAMP_SEGMENTE`, `SEGMENT`) ; `TimeInput`, `TimeInputSegment`.
- Champ en parties (jour, mois, année ; heures, minutes) qu'on tape au clavier, flèches ↑↓ pour avancer, dans l'ordre et les séparateurs du français (`locale="fr-FR"` par défaut, 24 h pour TimeInput). Les segments sont rendus et habillés d'office ; une fonction `children` pour les rendre soi-même.
- Valeurs : DateInput `"2026-12-03"` ; avec `granularity="minute"`, `"2026-12-03T18:30"` (date et heure locales, sans fuseau) ; TimeInput `"18:30"`. `null` tant qu'une partie manque. `onValueChange(value, details)`.
- `min`, `max` (ISO), `unavailable` (comme Calendar) ; hors bornes : `data-invalid` et formulaire bloqué, message traduit par `FieldError`.
- **Heure de Paris** : les valeurs n'ont pas de fuseau. L'écran les lit comme l'heure de Paris et les convertit avec `dateParis(jour, heure)` de `lib/heure-paris.ts` (et `partiesParis(instant)` pour pré-remplir), comme aujourd'hui.
- Correspondances : `<Input type="date" {...register("jour")}>` → `<DateInput>` dans un `Controller` (`value={field.value || null} onValueChange={(v) => field.onChange(v ?? "")}`) ou non contrôlé avec `name` ; `type="time"` → `TimeInput` ; `type="datetime-local"` → `DateInput granularity="minute"` (ou DateInput + TimeInput côte à côte, comme les lives).
- Un segment vide se lit « Empty » aux lecteurs d'écran (texte d'UI SDK, non modifiable dans cette version).

## calendar.tsx

Exports : `Calendar`, `CalendarMois` (projet), `CalendarHeading`, `CalendarPrevious`, `CalendarNext`, `CalendarGrid`, `CalendarWeekdays`, `CalendarWeekday`, `CalendarWeeks`, `CalendarDay`, `CalendarMonthSelect`, `CalendarYearSelect`.
- Défauts du projet : `locale="fr-FR"`, `weekStartsOn={1}` (lundi, dès le rendu serveur), `weekdayFormat="short"` (« lun. ») ; Précédent / Suivant nommés « Mois précédent » / « Mois suivant ».
- `Calendar` sans enfants rend `CalendarMois` (en-tête et grille d'un mois). Deux mois : `months={2}` et deux `CalendarMois` (`offset={1}` sur le second).
- `mode` `single` (date ISO ou `null`), `multiple` (tableau trié), `range` (`[début, fin]` ou `null`) ; `onValueChange(value, details)`, `month` / `onMonthChange` (`"2026-11"`), `min`, `max`, `unavailable` (`{ weekday: [0, 6] }`, `{ before }`, dates, fonction), `deselectable`, `minDays` / `maxDays`.
- Écrans : passer `timeZone="Europe/Paris"` pour que « aujourd'hui » soit celui de Paris (le fuseau ne change pas les dates choisies).
- Dessin des jours : 36 px (44 au doigt), aujourd'hui cerné, choisi en noir (jaune en sombre), plage en voile jaune, autres mois en encre 3, indisponible barré, hors bornes à 40 %.
- La vue Calendrier des lives (`?vue=calendrier`) est une grille de mois avec des lives dans les cases : à reprendre sur `Calendar` en phase écrans si les cases le permettent (`CalendarDay` accepte des enfants en fonction de son état), sinon le dire.

## date-picker.tsx

Exports : `DatePicker`, `DatePickerInput`, `DatePickerTrigger`, `DatePickerContent`, `DatePickerHint`, `DatePickerClear`, `DatePickerPreset` ; les parties du calendrier de `calendar.tsx` se posent dans `DatePickerContent`.
- Champ où l'on tape la date en français (« 03/12/2026 », lue à Entrée ou en quittant le champ) et bouton qui ouvre le calendrier (popup dans la top layer, ancré sous le champ). Valeur ISO comme Calendar (`mode="range"` : deux `DatePickerInput`, le second avec `end`).
- Sans enfants : `InputGroup` (dessin du champ) avec `DatePickerInput` et `DatePickerTrigger`, puis `DatePickerContent` (un mois). Dans un Field, le `FieldLabel` nomme le champ. Hors d'un Field, composer pour nommer le champ :
  ```tsx
  <DatePicker name="limite">
    <InputGroup className="pr-1">
      <DatePickerInput aria-label="Date limite" />
      <DatePickerTrigger />
    </InputGroup>
    <DatePickerContent />
  </DatePicker>
  ```
- Défauts du projet : `locale="fr-FR"`, lundi, `weekdayFormat="short"` ; bouton nommé « Choisir une date, 3 décembre 2026 », fenêtre « Choisir une date », effacement « Effacer la date » (UI SDK les nomme en anglais : contournement commenté).
- `DatePickerHint` montre le format attendu (« JJ/MM/AAAA »), à poser sous le champ si utile. `DatePickerPreset value="…"` : raccourci en bouton à contour. `closeOnSelect`, `dismissible`, `presentation="auto"` (feuille au doigt : non habillée ici, à éviter tant qu'elle n'est pas dessinée).
- Pas de DatePicker dans un `<form>` d'une fenêtre qui est elle-même dans un formulaire (règle des popups).

## input-group.tsx

Balisage du projet (le Combobox, la palette de commandes et le DatePicker y posent leur propre champ). Exports inchangés : `InputGroup`, `InputGroupAddon` (`align` `inline-start | inline-end | block-start | block-end`), `InputGroupButton`, `InputGroupText`, `InputGroupInput`, `InputGroupTextarea`.
- Le cadre lit le focus et l'erreur de n'importe quel `input` ou `textarea` posé dedans (`:is(input,textarea):focus`, `[aria-invalid=true]`) : plus de `data-slot="input-group-control"` (UI SDK ignore un `data-slot` passé en prop).
- `InputGroupInput` et `InputGroupTextarea` prennent l'API d'`Input` et de `Textarea` (UI SDK).

## Image Cropper

Aucun usage : les couvertures de formation sont typographiques (mot-titre sur la scène, `components/admin/constructeur/couverture-formation.tsx`), les offres n'ont pas d'image, `User.image` n'a pas d'écran d'envoi, et les captures des questions s'envoient telles quelles. Pas de `components/ui/image-cropper.tsx` ; à créer le jour où une image se recadre.

## Pièges de la bêta rencontrés

- Messages de validation de DateInput, TimeInput et DatePicker en anglais : traduits par `FieldError` (seulement quand il n'a pas d'enfants).
- Noms par défaut en anglais (« Choose date », « Previous month », « Remove <fichier> », annonces de FileInput, « Loading » du bouton) : remplacés par des valeurs par défaut françaises.
- Un `data-slot` passé en prop est ignoré : aucun habillage de ce lot n'en pose ; les sélecteurs lisent ceux d'UI SDK (`input`, `textarea`, `checkbox`, `radio`, `switch`, `field-label`, `date-input-segment`…).
- Segment vide annoncé « Empty » : pas de prop pour le changer.
