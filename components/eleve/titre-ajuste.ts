// Taille d'un titre de scène réglée sur sa longueur (couvertures, affiche « Reprendre », en-tête de formation) : un mot
// long ne se coupe pas et rien ne déborde, le titre tient sur `lignes` lignes au plus. Partagé serveur et navigateur.
// Largeurs moyennes d'Inter 700 avec l'approche de -0,035em, en em (mesurées dans le navigateur le 2026-11-01 :
// minuscule 0,57, capitale 0,66, étroite 0,30, m et w 0,90 ; arrondies au-dessus, environ 5 % de marge : « Démonstration »
// mesure 6,79em et compte ici pour 7,12em).
const ETROITES = new Set("iljtfrI.,;:'’!|()[] ");
const LARGES = new Set("mwMWŒœÆæ");

function largeur(texte: string) {
  let em = 0;
  for (const c of texte) {
    if (ETROITES.has(c)) em += 0.31;
    else if (LARGES.has(c)) em += 0.95;
    else if (c !== c.toLowerCase()) em += 0.7;
    else em += 0.6;
  }
  return em;
}

// Valeur CSS de font-size en unités du conteneur (cqi : largeur utile de la scène ou de sa colonne). Le titre prend sa
// taille maximale (`max`, et `cqi` pour suivre la largeur), sauf si son mot le plus long ou son texte entier sur
// `lignes` lignes ne tiendrait pas ; il ne descend jamais sous `plancher`.
export function tailleAjustee(texte: string, { max, cqi, lignes, plancher = "1.125rem" }: { max: string; cqi: number; lignes: number; plancher?: string }) {
  const mots = texte.split(/\s+/).filter(Boolean);
  const mot = Math.max(1, ...mots.map(largeur));
  const total = Math.max(1, largeur(texte));
  // 6 % de marge sur le mot le plus long ; une ligne coupée entre deux mots ne se remplit qu'à 85 % environ
  const parMot = 94 / mot;
  const parTotal = (lignes * 85) / total;
  return `max(${plancher}, min(${max}, ${cqi}cqi, ${parMot.toFixed(2)}cqi, ${parTotal.toFixed(2)}cqi))`;
}
