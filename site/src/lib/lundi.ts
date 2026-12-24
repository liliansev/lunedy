// « lundi 28 décembre » : le prochain lundi du visiteur, jamais aujourd'hui.
export function prochainLundi(maintenant = new Date()): string {
  const lundi = new Date(maintenant);
  lundi.setDate(lundi.getDate() + ((8 - lundi.getDay()) % 7 || 7));
  return new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" }).format(lundi);
}
