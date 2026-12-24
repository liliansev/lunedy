import { TriangleAlert, UserRound, Video } from "lucide-react";
import { FINE, INSECABLE, typographie } from "@/lib/typographie";

// Salle d'un créneau, telle que la ligne la montre. `hote` : « meet.google.com » ; `qui` : formateur et stagiaires.
export type SalleLigne = { id: string; libelle: string; url: string; hote: string; qui: string | null };

// Sous un créneau : ceux qui l'animent, ses salles de réunion et ce qui est à revoir (conflit d'horaires, stagiaires sans salle). Le même
// rendu dans l'administration et dans l'espace formateur, où les liens restent toujours ouverts.
export function ReunionsCreneau({ animateurs, salles, alertes = [] }: { animateurs: string[]; salles: SalleLigne[]; alertes?: string[] }) {
  if (!animateurs.length && !salles.length && !alertes.length) return null;
  return (
    <div className="texte-meta grid min-w-0 grid-cols-1 gap-1 text-ink-3">
      {animateurs.length ? (
        <span className="flex min-w-0 items-start gap-1.5">
          <UserRound className="mt-0.5 size-3.5 flex-none" strokeWidth={1.75} aria-hidden="true" />
          <span className="min-w-0">Animé par {animateurs.join(", ")}</span>
        </span>
      ) : null}
      {salles.length ? (
        <ul className="grid min-w-0 grid-cols-1 gap-1" aria-label="Salles de réunion">
          {salles.map((s) => (
            <li key={s.id} className="flex min-w-0 items-start gap-1.5 pointer-coarse:min-h-11 pointer-coarse:items-center">
              <Video className="mt-0.5 size-3.5 flex-none pointer-coarse:mt-0" strokeWidth={1.75} aria-hidden="true" />
              <span className="min-w-0 [overflow-wrap:anywhere]">
                <a
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block font-medium text-accent-text hover:underline pointer-coarse:py-3"
                >
                  {typographie(s.libelle)}
                  <span className="sr-only">, {s.hote} (nouvel onglet)</span>
                </a>
                {s.qui ? `, ${s.qui}` : null}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {alertes.map((c) => (
        <span key={c} className="flex min-w-0 items-start gap-1.5 font-medium text-warn-text">
          <TriangleAlert className="mt-0.5 size-3.5 flex-none" strokeWidth={1.75} aria-hidden="true" />
          <span className="min-w-0">{c}</span>
        </span>
      ))}
    </div>
  );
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

const hote = (url: string) => {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
};

export function versSallesLigne(salles: { id: string; libelle: string; url: string; formateur: string | null; stagiaires: string[] }[]): SalleLigne[] {
  return salles.map((s) => ({
    id: s.id,
    libelle: s.libelle,
    url: s.url,
    hote: hote(s.url),
    qui: [s.formateur, s.stagiaires.length ? `${s.stagiaires.length} stagiaire${s.stagiaires.length > 1 ? "s" : ""}` : null].filter(Boolean).join(", ") || null,
  }));
}
