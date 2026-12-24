const FORMAT = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Paris" });

export const dateColonne = (d: Date) => FORMAT.format(d);
