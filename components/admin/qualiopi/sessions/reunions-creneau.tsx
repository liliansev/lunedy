import { FINE, INSECABLE } from "@/lib/typographie";

// Salle d'un créneau, telle que la ligne la montre. `qui` : formateur et stagiaires.
export type SalleLigne = { id: string; libelle: string; url: string; qui: string | null };

export function momentCreneau(c: { debut: Date; fin: Date }, maintenant: Date) {
  return c.fin < maintenant ? ("passe" as const) : c.debut > maintenant ? ("a_venir" as const) : ("en_cours" as const);
}

// « Inès Belkacem, Paul Fontaine et 3 autres »
const listeCourte = (noms: string[], max = 4) => {
  const reste = noms.length - max;
  return reste > 1 ? `${noms.slice(0, max).join(", ")} et ${reste}${INSECABLE}autres` : noms.join(", ");
};

// Toutes les salles ont leurs stagiaires et certains inscrits n'y sont pas : ils ne verraient aucun lien
export function alerteSansSalle(salles: { stagiaires: string[] }[], inscrits: { id: string; nom: string }[]) {
  if (!salles.length || salles.some((s) => !s.stagiaires.length)) return [];
  const sans = inscrits.filter((i) => !salles.some((s) => s.stagiaires.includes(i.id))).map((i) => i.nom);
  return sans.length ? [`Sans salle${FINE}: ${listeCourte(sans)}`] : [];
}

export function versSallesLigne(salles: { id: string; libelle: string; url: string; formateur: string | null; stagiaires: string[] }[]): SalleLigne[] {
  return salles.map((s) => ({
    id: s.id,
    libelle: s.libelle,
    url: s.url,
    qui: [s.formateur, s.stagiaires.length ? `${s.stagiaires.length} stagiaire${s.stagiaires.length > 1 ? "s" : ""}` : null].filter(Boolean).join(", ") || null,
  }));
}
