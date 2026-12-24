// Les événements se saisissent en heure de Paris (heure d'été comprise) et se stockent en UTC.

const FUSEAU = "Europe/Paris";

// Décalage de Paris par rapport à UTC à un instant donné, en minutes (60 l'hiver, 120 l'été).
function decalageMinutes(instant: Date) {
  const nom = new Intl.DateTimeFormat("en-US", { timeZone: FUSEAU, timeZoneName: "longOffset" })
    .formatToParts(instant)
    .find((p) => p.type === "timeZoneName")?.value;
  const m = nom?.match(/GMT([+-])(\d{2}):(\d{2})/);
  return m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0;
}

// « 2026-12-03 » et « 18:30 » à Paris → instant UTC. Deux passes : le décalage se lit à l'heure visée.
export function dateParis(jour: string, heure: string) {
  const naif = new Date(`${jour}T${heure}:00Z`);
  const premier = new Date(naif.getTime() - decalageMinutes(naif) * 60_000);
  return new Date(naif.getTime() - decalageMinutes(premier) * 60_000);
}

// Instant → jour et heure à Paris, pour pré-remplir un formulaire.
export function partiesParis(instant: Date) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("fr-FR", {
      timeZone: FUSEAU,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(instant)
      .map((x) => [x.type, x.value]),
  );
  return { jour: `${p.year}-${p.month}-${p.day}`, heure: `${p.hour}:${p.minute}` };
}

// Créneau sans intitulé : sa demi-journée le nomme (« 09:00 » ou « 9 h »)
export function momentDuJour(debut: string, fin: string) {
  const [d, f] = [Number.parseInt(debut, 10), Number.parseInt(fin, 10)];
  if (d >= 18) return "Soirée";
  if (d >= 12) return "Après-midi";
  return f >= 15 ? "Journée" : "Matin";
}
