import { ShoppingBag } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import Link from "next/link";
import { CarteOffre } from "@/components/eleve/boutique/carte-offre";
import { EntetePageEleve } from "@/components/eleve/entete-page-eleve";
import { EtatVide } from "@/components/etat-vide";
import { buttonVariants } from "@/components/ui/button";
import { cardVariants } from "@/components/ui/card";
import { type OffreBoutique, offresDuCatalogue } from "@/lib/boutique";
import { vitrineCreem } from "@/lib/creem";
import { exigerUtilisateur } from "@/lib/session";

export const metadata: Metadata = { title: "Catalogue" };

// Les familles du catalogue, dans cet ordre : les sessions datées (bootcamps), les formations, les lives seuls.
type Famille = "sessions" | "formations" | "lives";
const FAMILLES: { cle: Famille; titre: string }[] = [
  { cle: "sessions", titre: "Sessions" },
  { cle: "formations", titre: "Formations" },
  { cle: "lives", titre: "Lives" },
];
const familleDe = (offre: OffreBoutique): Famille => (offre.debut || offre.fin ? "sessions" : offre.formations.length ? "formations" : "lives");

// Catalogue de l'élève (« Catalogue » dans la barre latérale, 2026-12-05) : ce qu'il peut ajouter à ses accès. Les
// offres publiées qui ont une formule en vente et qui lui apportent quelque chose (lib/boutique.ts) : une formation
// qu'il n'a pas, l'accès aux lives pour une durée, un bootcamp. Une offre dont tous les accès ont une durée reste là
// quand il l'a déjà : il la reprend pour prolonger. Refonte du 2026-12-06 : une offre par ligne (scène à gauche,
// premières étapes du parcours à droite dès 760 px), rangées par famille (sessions, formations, lives) dès qu'il y en a
// deux. L'accueil garde sa section « À découvrir », avec les cartes en colonne. Avec la vitrine de la boutique Creem
// (2026-12-19, lib/creem.ts), la page y renvoie : c'est là que l'élève choisit et paie.
export default async function PageCatalogue() {
  const utilisateur = await exigerUtilisateur();
  const vitrine = vitrineCreem();
  if (vitrine) redirect(vitrine);
  // Places, fin des inscriptions et accès en cours dépendent de l'heure de la requête.
  await connection();
  const offres = await offresDuCatalogue(utilisateur.id);
  const familles = FAMILLES.map((f) => ({ ...f, offres: offres.filter((o) => familleDe(o) === f.cle) })).filter((f) => f.offres.length);

  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-carte px-page py-page">
      <EntetePageEleve titre="Catalogue" chapo="À ajouter à vos accès, quand vous voulez" />
      {familles.length > 1 ? (
        familles.map((famille) => (
          <section key={famille.cle} aria-labelledby={`famille-${famille.cle}`} className="grid gap-3.5">
            <h2 id={`famille-${famille.cle}`} className="titre-section flex items-baseline gap-2.5">
              {famille.titre}
              <span className="donnee text-sm font-normal text-ink-3">{famille.offres.length}</span>
            </h2>
            <ListeOffres offres={famille.offres} />
          </section>
        ))
      ) : offres.length ? (
        <>
          {/* Niveau de titre entre le h1 et les h3 des cartes (hors du flux : aucun écart ajouté à la grille) */}
          <h2 className="sr-only">Offres</h2>
          <ListeOffres offres={offres} />
        </>
      ) : (
        <div className={cardVariants()}>
          <EtatVide
            Icone={ShoppingBag}
            titre="Rien à ajouter pour l’instant"
            action={
              <Link href="/" className={buttonVariants({ variant: "outline" })}>
                Revenir à l’accueil
              </Link>
            }
          >
            Vous avez déjà tout ce qui est proposé
          </EtatVide>
        </div>
      )}
    </main>
  );
}

function ListeOffres({ offres }: { offres: OffreBoutique[] }) {
  return (
    <ul className="grid gap-4">
      {offres.map((offre) => (
        <li key={offre.id} className="grid">
          <CarteOffre offre={offre} disposition="ligne" />
        </li>
      ))}
    </ul>
  );
}
