import { GraduationCap } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { EntetePageEleve } from "@/components/eleve/entete-page-eleve";
import { EtatVide } from "@/components/etat-vide";
import { CarteParcours } from "@/components/qualiopi/etapes-parcours";
import { buttonVariants } from "@/components/ui/button";
import { parcoursDe } from "@/lib/qualiopi/parcours";
import { exigerUtilisateur } from "@/lib/session";

export const metadata: Metadata = { title: "Mon parcours" };

// Mon parcours (Qualiopi) : une carte par session où l'élève est inscrit, avec les étapes de son parcours de formation
// (accueil, questionnaires, leçons, émargement, documents) et la prochaine à faire. Sans inscription : un état vide qui
// renvoie à l'accueil (le lien de la barre latérale n'apparaît qu'avec une inscription, l'adresse peut venir d'un e-mail).
export default async function PageParcours() {
  const utilisateur = await exigerUtilisateur();
  // Ouverture des étapes et des créneaux : à l'heure de la requête
  await connection();
  const parcours = await parcoursDe(utilisateur.id);
  return (
    <main className="grid mx-auto w-full max-w-page-formulaire content-start gap-carte px-page py-page">
      <EntetePageEleve titre="Mon parcours" chapo={parcours.length ? "Les étapes de votre formation, dans l’ordre" : undefined} />
      {parcours.length ? (
        // Une seule action principale par écran : le jaune va à la première session
        parcours.map((p, i) => <CarteParcours key={p.id} parcours={p} principale={i === 0} />)
      ) : (
        <EtatVide
          Icone={GraduationCap}
          titre="Aucune session pour l’instant"
          action={
            <Link href="/" className={buttonVariants({ variant: "outline" })}>
              Retour à l’accueil
            </Link>
          }
        >
          Votre inscription apparaîtra ici
        </EtatVide>
      )}
    </main>
  );
}
