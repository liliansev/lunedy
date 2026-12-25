const enClair = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });

const dansJours = (depart: Date, jours: number) => {
  const date = new Date(depart);
  date.setDate(date.getDate() + jours);
  return enClair.format(date);
};

// « lundi 28 décembre » : le prochain lundi du visiteur, jamais aujourd'hui.
export const prochainLundi = (maintenant = new Date()) => dansJours(maintenant, (8 - maintenant.getDay()) % 7 || 7);

// La date du jour : le visiteur signe aujourd'hui.
export const aujourdhui = (maintenant = new Date()) => dansJours(maintenant, 0);
