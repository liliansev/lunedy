// Typographie française. Partagé entre serveur et navigateur.
export const FINE = " ";
export const INSECABLE = " ";
// Trait d'union insécable (U+2011) : « e‑mail » ne se coupe jamais en « e- / mail ».
export const TRAIT_INSECABLE = "‑";
export const EMAIL = `e${TRAIT_INSECABLE}mail`;

// « e-mail », « e-mails » insécables dans un texte (le trait d'union devient U+2011). Pour un texte écrit dans le code,
// préférez la constante EMAIL : `Votre adresse ${EMAIL}`.
const E_MAIL = /\b([eE])-mail(s?)\b/g;
export function emailInsecable(texte: string) {
  return texte.replace(E_MAIL, `$1${TRAIT_INSECABLE}mail$2`);
}

// Le jour, son mois (et l'année) ne se séparent pas en fin de ligne : « 23 nov. », « 1er décembre », « 30 sept. 2025 »
// (espaces insécables). À poser sur une date déjà écrite (Intl, date-fns, dateCourte de components/eleve/format.ts).
const MOIS = "janv\\.?|janvier|févr\\.?|février|mars|avr\\.?|avril|mai|juin|juil\\.?|juillet|août|sept\\.?|septembre|oct\\.?|octobre|nov\\.?|novembre|déc\\.?|décembre";
const JOUR_MOIS = new RegExp(`(\\d{1,2}(?:er)?)[ \\u00a0](${MOIS})(?:[ \\u00a0](\\d{4}))?(?!\\p{L})`, "giu");
const lierDate = (_: string, jour: string, mois: string, annee?: string) => `${jour}${INSECABLE}${mois}${annee ? `${INSECABLE}${annee}` : ""}`;
export function dateInsecable(texte: string) {
  return texte.replace(JOUR_MOIS, lierDate);
}

// Le premier du mois s'écrit « 1er » (Intl rend « 1 déc. »), dans une date déjà écrite ou un jour seul
export const premierDuMois = (texte: string) => texte.replace(/(?<!\d)1(?=$|[ \u00a0]\p{L})/gu, "1er");

// Espaces insécables du français dans un texte saisi par l'admin : avant « ? ! ; : % » et « », après « et avant ».
// Une espace normale y laisserait le signe partir seul à la ligne. Apostrophe droite entre deux lettres : ’.
// « e-mail » et « 23 nov. » ne se coupent pas non plus.
export function typographie(texte: string) {
  return texte
    .replace(/[ \u00a0]+([?!;:%»])/g, `${FINE}$1`)
    .replace(/«[ \u00a0]+/g, `«${FINE}`)
    .replace(/(\S)([?!;](?:\s|$))/g, (m, avant: string, signe: string) => (avant === FINE ? m : `${avant}${FINE}${signe}`))
    // Deux-points collé à un mot (« Quiz: webhooks ») ; ni les heures (18:30) ni les adresses (https://) ne sont touchées.
    .replace(/(\p{L}):(?=\s|$)/gu, `$1${FINE}:`)
    .replace(/(\p{L})'(?=\p{L})/gu, "$1’")
    // Un point médian qui sépare (« Bootcamp n8n · décembre ») reste accroché au mot d'avant : une ligne ne commence pas par « · ».
    .replace(/(\S)[ \u00a0]+·(?=\s)/g, `$1${INSECABLE}·`)
    .replace(E_MAIL, `$1${TRAIT_INSECABLE}mail$2`)
    .replace(JOUR_MOIS, lierDate);
}

const NOMBRE = new Intl.NumberFormat("fr-FR");

// Texte placé au milieu d'une phrase : seule la première lettre baisse, un nom propre garde la sienne (« lien Vimeo »).
export function enMinuscule(texte: string) {
  return texte.charAt(0).toLowerCase() + texte.slice(1);
}

// Nombre à la française : « 1 240 » (espace fine insécable entre les milliers). À poser en mono (classe donnee).
export function formaterNombre(n: number) {
  return NOMBRE.format(n);
}

// Pourcentage : « 47 % », espace fine insécable avant le signe, arrondi à l'unité.
export function pourcentage(valeur: number) {
  return `${Math.round(valeur)}${FINE}%`;
}

// Guillemets français autour d'un texte : « … » avec espaces fines insécables.
export function guillemets(texte: string) {
  return `«${FINE}${texte}${FINE}»`;
}

// « de » devant un nom de personne, élidé devant une voyelle : « Jurés d’Élève Test », « Jurés de Hugo Petit » (le h
// d'un prénom n'est pas élidé : « de Hugo » comme « de Hélène » restent les formes courantes de l'administration).
export function deNom(nom: string) {
  return /^[aeiouyàâäéèêëîïôöùûüÿæœ]/i.test(nom.trim()) ? `d’${nom.trim()}` : `de ${nom.trim()}`;
}

// Nom cité dans un titre ou une phrase (« Archiver « Bootcamp n8n en 5 jours » ? ») : guillemets, et un nom court
// (32 caractères au plus) qui ne se coupe pas : la ligne passe avant le guillemet ouvrant. Un nom plus long garde ses
// espaces sécables, pour ne pas déborder d'une fenêtre au téléphone.
export function nomCite(texte: string) {
  const nom = texte.trim();
  return guillemets(nom.length <= 32 ? nom.replace(/ /g, INSECABLE) : nom);
}
