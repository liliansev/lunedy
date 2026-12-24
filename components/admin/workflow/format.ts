import { INSECABLE, nomCite } from "@/lib/typographie";

// Mises en forme partagées par la liste (composant serveur) et la toile (composants client) des workflows.

// « 1 nov. à 14:32 », heure de Paris
export function quandParis(instant: Date | string) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(instant))
      .map((x) => [x.type, x.value]),
  );
  return `${p.day} ${p.month} à ${p.hour}:${p.minute}`;
}

export const nombre = (k: number, un: string, plusieurs: string) => `${k}${INSECABLE}${k > 1 ? plusieurs : un}`;

// Le nom cité d'une automatisation : entre guillemets, ou son libellé (qui en contient déjà).
export const citer = (a: { nom: string | null; libelle: string }) => (a.nom ? nomCite(a.nom) : a.libelle);
