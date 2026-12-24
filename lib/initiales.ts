// Initiales d'un nom pour les avatars : « Léa Martin » → « LM », « Julien Roux-Delacroix » → « JR ».
// Première lettre (ou chiffre) des deux premiers mots ; un signe ou un émoji en tête de mot est sauté.
export const initiales = (nom: string) =>
  nom
    .split(/[\s-]+/)
    .map((mot) => mot.match(/[\p{L}\p{N}]/u)?.[0])
    .filter((lettre): lettre is string => Boolean(lettre))
    .slice(0, 2)
    .map((lettre) => lettre.toUpperCase())
    .join("");

// Teinte d'avatar par personne (planches C-Admin et B-Admin) : cinq pastels tirés des couleurs de tags, mêlés à la carte
// en clair, à l'encre claire en sombre (pastels plus soutenus, comme la planche B). Le jaune en est sorti le 2026-11-13 au
// soir (réservé aux boutons, compteurs et réussites). Le même nom donne toujours la même teinte. Texte noir sur chacune : 13:1 au moins en clair, 8:1 au moins en sombre.
// Usage : <AvatarFallback className={teinteAvatar(nom)}>{initiales(nom)}</AvatarFallback>
const TEINTES_AVATAR = [
  "bg-[color-mix(in_srgb,var(--tag-olive)_17%,var(--surface))] dark:bg-[color-mix(in_srgb,var(--tag-olive)_55%,var(--ink))]",
  "bg-[color-mix(in_srgb,var(--tag-bleu)_17%,var(--surface))] dark:bg-[color-mix(in_srgb,var(--tag-bleu)_55%,var(--ink))]",
  "bg-[color-mix(in_srgb,var(--tag-sarcelle)_17%,var(--surface))] dark:bg-[color-mix(in_srgb,var(--tag-sarcelle)_55%,var(--ink))]",
  "bg-[color-mix(in_srgb,var(--tag-rose)_15%,var(--surface))] dark:bg-[color-mix(in_srgb,var(--tag-rose)_55%,var(--ink))]",
  "bg-[color-mix(in_srgb,var(--tag-violet)_16%,var(--surface))] dark:bg-[color-mix(in_srgb,var(--tag-violet)_55%,var(--ink))]",
] as const;

export function teinteAvatar(nom: string) {
  let empreinte = 7;
  for (const lettre of nom.trim().toLowerCase()) empreinte = (empreinte * 31 + lettre.codePointAt(0)!) >>> 0;
  return `${TEINTES_AVATAR[empreinte % TEINTES_AVATAR.length]} text-ink dark:text-encre-matiere`;
}

// « de » devant un nom, élidé devant une voyelle ou un h : « l’adresse d’Aïcha Bouaziz », « l’adresse de Camille Martin ».
// Utilisable côté serveur comme côté client (même règle que le menu des actions d'un élève).
export const deNom = (nom: string) => (/^[aeiouhàâäéèêëîïôöùûüœæ]/i.test(nom.trim()) ? `d’${nom}` : `de ${nom}`);
