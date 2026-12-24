import { Eye } from "lucide-react";
import { Suspense } from "react";
import { revenirALAdmin } from "@/components/apercu/actions";
import { BoutonRevenir } from "@/components/apercu/bouton-revenir";
import { SuiviApercu } from "@/components/apercu/suivi-apercu";
import { VoirEnTantQue } from "@/components/apercu/voir-en-tant-que";
import { signatureCible } from "@/lib/apercu";
import { etatApercu, utilisateurReel } from "@/lib/session";
import { FINE, guillemets, typographie } from "@/lib/typographie";

// Bande de l'aperçu (« Voir en tant que », lib/apercu.ts), en haut de l'espace élève et de la leçon, pour qu'on n'oublie
// pas qu'on regarde l'espace d'un autre : voile ardoise et liseré ardoise de 2 px (repasse du 2026-12-05 : sur le gris de
// la barre d'administration, elle se confondait avec la page, 1,07:1 en clair). Elle dit ce qu'on voit (un membre d'un
// groupe d'accès, ou un élève précis), « Changer » rouvre le choix, « Revenir à l'admin » ferme l'aperçu. Au téléphone,
// une ligne, deux au plus pour un nom long : « Aperçu : <cible> » et « Revenir à l'admin » (le détail reste dit aux lecteurs d'écran, l'œil de la
// barre haute change de cible). Rien hors aperçu. Sur « Mon compte », l'aperçu ne s'applique pas (la page reste celle de
// l'admin) : la bande le dit. Pour un admin, SuiviApercu redemande la mise en page quand l'aperçu change d'une page ou
// d'un onglet à l'autre. Lit la session : sous sa propre limite <Suspense>, la page s'affiche sans l'attendre.
export function BandeauApercu() {
  return (
    <Suspense fallback={null}>
      <Bande />
    </Suspense>
  );
}

async function Bande() {
  const [reel, apercu] = await Promise.all([utilisateurReel(), etatApercu()]);
  if (reel?.role !== "ADMIN") return null;
  const suivi = <SuiviApercu rendu={apercu ? `${signatureCible(apercu.cible)}:${apercu.applique}` : ""} />;
  if (!apercu) return suivi;
  const { cible } = apercu;
  // Un groupe se cite entre guillemets ; le nom d'une personne s'écrit tel quel.
  const nom = cible.type === "eleve" ? typographie(cible.nom) : guillemets(typographie(cible.nom));
  return (
    <>
      {suivi}
      <aside aria-label="Aperçu de l’espace élève" className="border-b-2 border-ardoise bg-ardoise-voile text-ink">
        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 px-page py-2 sm:py-2.5">
          <p className="flex min-w-0 flex-1 items-start gap-2.5 text-sm text-pretty text-ink-2 sm:basis-[300px]">
            <Eye className="mt-0.5 size-4 shrink-0 text-ardoise-texte" strokeWidth={1.75} aria-hidden="true" />
            {!apercu.applique ? (
              <span className="min-w-0 max-sm:line-clamp-2">
                <strong className="font-semibold text-ink">Aperçu en pause{FINE}:</strong> <span className="sm:hidden">{nom}</span>
                <span className="max-sm:sr-only">
                  cette page est celle de votre propre compte. Le reste de l’espace s’affiche comme pour{" "}
                  {cible.type === "eleve" ? nom : <>un membre de {nom}</>}.
                </span>
              </span>
            ) : cible.type === "eleve" ? (
              <span className="min-w-0 max-sm:line-clamp-2">
                <strong className="font-semibold text-ink">Aperçu{FINE}:</strong> <span className="sm:hidden">{nom}</span>
                <span className="max-sm:sr-only">vous voyez l’espace comme {nom}, avec ses accès et sa progression. Rien n’est écrit sur son compte.</span>
              </span>
            ) : (
              <span className="min-w-0 max-sm:line-clamp-2">
                <strong className="font-semibold text-ink">Aperçu{FINE}:</strong> <span className="sm:hidden">{nom}</span>
                <span className="max-sm:sr-only">vous voyez l’espace comme un membre de {nom}. Vos actions sont celles d’un compte d’aperçu.</span>
              </span>
            )}
          </p>
          <div className="flex shrink-0 items-center gap-1.5">
            <VoirEnTantQue apparence="bande" className="max-sm:hidden" />
            <form action={revenirALAdmin}>
              <BoutonRevenir />
            </form>
          </div>
        </div>
      </aside>
    </>
  );
}
