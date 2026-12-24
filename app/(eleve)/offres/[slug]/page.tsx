import { Eye } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { BarreVitrine } from "@/components/eleve/boutique/barre-vitrine";
import { EnteteOffre } from "@/components/eleve/boutique/entete-offre";
import { enMots, prixDAppel } from "@/components/eleve/boutique/format-offre";
import { CarteInscription, etatVitrine, PanneauVitrine } from "@/components/eleve/boutique/panneaux-vitrine";
import { SectionParcours } from "@/components/eleve/boutique/parcours";
import { RetourAchatEncart } from "@/components/eleve/boutique/retour-achat";
import { ContenuMarkdown } from "@/components/lecon/contenu-markdown";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { offreDeLaVitrine, offresDuCatalogue } from "@/lib/boutique";
import { formationsDeLEleve } from "@/lib/catalogue";
import { exigerUtilisateur } from "@/lib/session";
import { cn } from "@/lib/utils";

export async function generateMetadata({ params }: PageProps<"/offres/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const utilisateur = await exigerUtilisateur();
  const offre = await offreDeLaVitrine(utilisateur, slug);
  // Offre inconnue : la page affichée est sa page introuvable, l'onglet le dit aussi.
  return { title: offre?.titre ?? "Offre introuvable" };
}

// Vitrine d'une offre (refonte du 2026-12-06, « le programme en fil ») : une offre se vend par ce qu'on va traverser.
// En tête, la scène (fil de ce que l'offre contient, titre, accroche, trois faits) ; puis la présentation (Markdown saisi
// dans l'admin, rendu comme une leçon, sans carte autour) et « Le parcours » (formations, modules, lives datés et
// livrables sur un même fil vertical, lus sur les groupes d'accès de l'offre). Offre ouverte : la carte des formules est à
// droite dès 1 000 px de contenu, collante dès le haut de la page (l'en-tête est alors dans la colonne de gauche et ne
// redit pas le prix) ; en dessous, elle vient après le parcours, et le prix de l'en-tête et la barre collante y mènent.
// Inscrit, complet, terminé : le panneau de l'en-tête le dit, sans bouton de paiement ; fermée, il propose une suite
// (les autres offres du catalogue, sinon d'écrire pour être prévenu, décision du 2026-11-13). En aperçu (l'admin
// regarde l'espace comme un membre), les formules se lisent sans bouton de paiement : /acheter le refuserait aussi.
export default async function PageVitrine({ params, searchParams }: PageProps<"/offres/[slug]">) {
  const [{ slug }, { achat }] = await Promise.all([params, searchParams]);
  const utilisateur = await exigerUtilisateur();
  // Places, fin des inscriptions et lives à venir dépendent de l'heure de la requête.
  await connection();
  const [offre, formations] = await Promise.all([
    offreDeLaVitrine(utilisateur, slug),
    // L'état de l'accès d'une formation déjà suivie (« Accès retiré le 31 oct. ») : la page s'en passe en cas d'échec.
    formationsDeLEleve(utilisateur.id).catch((erreur: unknown) => {
      console.error("[vitrine] formations de l'élève non lues", erreur);
      return [];
    }),
  ]);
  if (!offre) notFound();

  const etat = etatVitrine(offre);
  const ouverte = etat === "ouverte";
  // Fermée : les autres offres en vente, vers lesquelles le panneau mène ; en cas d'échec, il propose d'écrire.
  const fermee = etat === "terminees" || etat === "complet" || etat === "hors_vente";
  const autres = fermee
    ? await offresDuCatalogue(utilisateur.id).then(
        (offres) => offres.filter((o) => o.id !== offre.id).length,
        (erreur: unknown) => {
          console.error("[vitrine] catalogue non lu", erreur);
          return 0;
        },
      )
    : 0;
  const acces = new Map(formations.flatMap((f) => (f.acces.etat === "termine" ? [[f.id, f.acces] as const] : [])));
  // Places et date ne se disent que dans la carte des formules (une seule mention) ; fermée, le panneau le dit.
  const prix = ouverte ? prixDAppel(offre.formules) : null;

  return (
    // Au téléphone, la barre d'action collante (BarreVitrine) ne doit rien recouvrir en bas de page.
    <main className={cn("grid mx-auto w-full max-w-page-fiche content-start gap-carte px-page py-page", ouverte && "pb-28 @min-[1000px]:pb-page")}>
      <RetourAchatEncart raison={achat} />
      {offre.publiee ? null : (
        <Alert variant="info">
          <Eye strokeWidth={1.75} aria-hidden="true" />
          <AlertTitle>Aperçu d’une vitrine non publiée</AlertTitle>
          <AlertDescription>Seule l’administration la voit. Publiez-la pour qu’elle apparaisse dans le catalogue des élèves.</AlertDescription>
        </Alert>
      )}

      {/* Dès 1 000 px de contenu, deux colonnes : la lecture à gauche (en-tête, présentation, parcours), la carte des
          formules à droite, collante dès le haut (même bord haut que l'en-tête). Le texte de la présentation garde la
          mesure d'une leçon (`max-w-lecon`, environ 72 caractères par ligne) ; l'en-tête et le parcours vont au bord de la
          colonne (toute la largeur quand l'offre est fermée, comme le programme d'une formation). */}
      <div className={cn("grid items-start gap-carte", ouverte && "@min-[1000px]:grid-cols-[minmax(0,1fr)_360px]")}>
        <div className="grid min-w-0 gap-carte">
          <EnteteOffre offre={offre} ouverte={ouverte} aside={<PanneauVitrine offre={offre} autres={autres} />} />
          {offre.presentation ? (
            <section aria-labelledby="titre-presentation" className="grid gap-3.5">
              <h2 id="titre-presentation" className="titre-section">
                Présentation
              </h2>
              {/* Les titres saisis (« Pour qui », « Le déroulé ») descendent d'un niveau : sous « Présentation », ce sont des
                  sous-sections (h3), pas ses voisines. */}
              <div className="max-w-lecon [&_h3:first-child]:mt-0">
                <ContenuMarkdown source={sousTitres(offre.presentation)} />
              </div>
            </section>
          ) : null}
          <SectionParcours offre={offre} acces={acces} />
        </div>
        {ouverte ? (
          <CarteInscription
            offre={offre}
            apercu={Boolean(utilisateur.apercu)}
            className="@min-[1000px]:sticky @min-[1000px]:top-page @min-[1000px]:col-start-2 @min-[1000px]:row-start-1"
          />
        ) : null}
      </div>
      {ouverte ? <BarreVitrine prix={prix} prixLu={prix ? enMots(prix) : null} action={offre.finAcces ? "Prolonger mon accès" : undefined} /> : null}
    </main>
  );
}

// Titres d'une présentation en Markdown, un niveau plus bas (« # » et « ## » deviennent « ### », « ### » devient
// « #### ») hors des blocs de code : la page a son h1 (le titre de l'offre) et son h2 (« Présentation »).
function sousTitres(source: string) {
  let code = false;
  return source
    .split("\n")
    .map((ligne) => {
      if (/^\s*(```|~~~)/.test(ligne)) code = !code;
      if (code) return ligne;
      return ligne.replace(/^(#{1,5})(\s)/, (_, dieses: string, espace: string) => `${"#".repeat(dieses.length <= 2 ? 3 : dieses.length + 1)}${espace}`);
    })
    .join("\n");
}
