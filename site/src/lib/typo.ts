// Typographie française : apostrophes courbes et espaces insécables. Appliquée une fois à tout le texte des pages
// (src/middleware.ts) et par les scripts aux phrases qu'ils écrivent : les textes du dépôt gardent des espaces simples.

const FINE = "\u202f";
const INSECABLE = "\u00a0";
const SOUDE = "\u2060";

export function typo(texte: string): string {
  return texte
    .replace(/(\p{L})'(?=\p{L})/gu, "$1’")
    .replace(/ ([;!?])/g, `${FINE}$1`)
    .replace(/ :/g, `${INSECABLE}:`)
    .replace(/« /g, `«${INSECABLE}`)
    .replace(/ »/g, `${INSECABLE}»`)
    .replace(/(\d) (?=\d{3}(?!\d))/g, `$1${FINE}`)
    .replace(/(\d)[ \u202f](?=(?:€|%|h\b|min\b|mois\b|jours\b|minutes\b|indicateurs\b))/g, `$1${INSECABLE}`)
    .replace(/\b(e-(?=mail)|au-(?=delà)|demi-(?=journée))/g, `$1${SOUDE}`)
    .replace(/(\bh) (?=\d)/g, `$1${INSECABLE}`)
    .replace(/€ (?=HT\b)/g, `€${INSECABLE}`);
}
