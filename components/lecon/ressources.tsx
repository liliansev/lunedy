import { Download, FileText } from "lucide-react";
import { Suspense } from "react";
import { tailleRessource, type Ressource } from "@/lib/ressources";
import { INSECABLE } from "@/lib/typographie";

const NOMBRE = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

// « 4 Ko », « 1,2 Mo »
function formaterTaille(octets: number) {
  if (octets < 1024 * 1024) return `${Math.max(1, Math.round(octets / 1024))}${INSECABLE}Ko`;
  return `${NOMBRE.format(octets / (1024 * 1024))}${INSECABLE}Mo`;
}

async function Taille({ leconId, nom }: { leconId: string; nom: string }) {
  const octets = await tailleRessource(leconId, nom);
  return octets ? (
    <>
      {" · "}
      <span className="donnee">{formaterTaille(octets)}</span>
    </>
  ) : null;
}

// Section Ressources d'une leçon sans vidéo (maquette s5, .file) : une carte par fichier joint, icône, nom, type et taille ;
// toute la carte télécharge le fichier. La taille arrive à part (R2), la liste s'affiche sans l'attendre.
export function Ressources({ leconId, ressources }: { leconId: string; ressources: Ressource[] }) {
  return (
    <ul className="grid gap-2">
      {ressources.map((r) => (
        <li key={r.nom}>
          <a
            href={r.href}
            download={r.nom}
            className="group/fichier grid grid-cols-[38px_minmax(0,1fr)_auto] items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2.5 transition-colors hover:border-line-strong hover:bg-hover active:bg-hover"
          >
            <span className="grid size-[38px] place-items-center rounded-sm bg-surface-2 text-ink-2" aria-hidden="true">
              <FileText className="size-[18px]" strokeWidth={1.75} />
            </span>
            <span className="min-w-0">
              <b className="block truncate text-[0.9375rem] font-semibold">{r.libelle}</b>
              <span className="texte-meta block text-ink-3">
                {r.type}
                <Suspense fallback={null}>
                  <Taille leconId={leconId} nom={r.nom} />
                </Suspense>
              </span>
            </span>
            <span className="grid size-8 place-items-center rounded-md text-ink-3 transition-colors group-hover/fichier:text-accent-text" aria-hidden="true">
              <Download className="size-4" strokeWidth={1.75} />
            </span>
            <span className="sr-only">, télécharger</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
