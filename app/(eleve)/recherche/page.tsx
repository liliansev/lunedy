import { Search, SearchX, TextCursorInput } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EntetePageEleve } from "@/components/eleve/entete-page-eleve";
import { ChampRecherche } from "@/components/eleve/recherche/champ-recherche";
import { LONGUEUR_MAX, LONGUEUR_MIN, lireRequete } from "@/lib/validations/recherche";
import { ContenuResultat, IconeResultat } from "@/components/eleve/recherche/resultat";
import { EtatVide } from "@/components/etat-vide";
import { Card } from "@/components/ui/card";
import { type ReponseRecherche, RESULTATS_MAX, rechercher } from "@/lib/recherche";
import { exigerUtilisateur } from "@/lib/session";
import { FINE, guillemets } from "@/lib/typographie";

export const metadata: Metadata = { title: "Recherche" };

// La requête affichée dans un titre, raccourcie : un long collage ne doit pas déborder sur un téléphone.
const court = (q: string) => (q.length > 40 ? `${q.slice(0, 39).trimEnd()}…` : q);

// Recherche dans les formations de l'élève (lib/recherche.ts) : le champ en tête, la requête dans l'adresse (?q=…),
// puis les résultats classés (titre, puis chapitre de vidéo, puis texte), 50 au plus, groupés sous le nom de leur
// formation (dans l'ordre du premier résultat de chacune ; la ligne ne répète plus la formation, 2026-11-13). Même
// colonne que les autres pages de l'élève (bord gauche commun) ; le champ et les lignes gardent leur mesure.
export default async function PageRecherche({ searchParams }: PageProps<"/recherche">) {
  const [utilisateur, params] = await Promise.all([exigerUtilisateur(), searchParams]);
  const requete = lireRequete(params.q);
  const reponse = requete.etat === "ok" ? await rechercher(utilisateur, requete.q) : null;

  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-carte px-page py-page">
      <EntetePageEleve titre="Recherche">
        <div className="max-w-page-formulaire">
          <ChampRecherche valeur={requete.etat === "vide" ? "" : requete.q} />
        </div>
      </EntetePageEleve>

      {/* Les états vides partent du bord gauche, sous le champ, comme la page (EtatVide alignement="gauche"). */}
      {requete.etat === "vide" ? (
        <EtatVide Icone={Search} titre="Cherchez dans vos formations" alignement="gauche">
          Leçons, chapitres des vidéos et rediffusions
        </EtatVide>
      ) : requete.etat === "courte" ? (
        <EtatVide Icone={TextCursorInput} titre="Un caractère ne suffit pas" alignement="gauche">
          Saisissez au moins {LONGUEUR_MIN} caractères
        </EtatVide>
      ) : requete.etat === "longue" ? (
        <EtatVide Icone={TextCursorInput} titre="Recherche trop longue" alignement="gauche">
          {LONGUEUR_MAX} caractères au plus
        </EtatVide>
      ) : reponse ? (
        <Resultats q={requete.q} reponse={reponse} />
      ) : null}
    </main>
  );
}

function Resultats({ q, reponse }: { q: string; reponse: ReponseRecherche }) {
  const { resultats, total } = reponse;
  if (!resultats.length) {
    return (
      <EtatVide
        Icone={SearchX}
        titre={`Aucun résultat pour ${guillemets(court(q))}`}
        alignement="gauche"
        action={
          <ul className="grid max-w-[46ch] list-disc gap-1.5 pl-5 text-left text-sm text-ink-2 marker:text-ink-3">
            <li>Accents et majuscules ne comptent pas{FINE}; vérifiez l’orthographe.</li>
            <li>Chaque mot doit se trouver dans le résultat{FINE}: essayez-en moins, ou un mot plus court.</li>
          </ul>
        }
      >
        Essayez un autre mot
      </EtatVide>
    );
  }
  return (
    <section aria-label="Résultats" className="grid gap-3">
      <p className="texte-meta text-ink-3" role="status">
        {total > RESULTATS_MAX ? (
          <>
            Les <span className="donnee">{RESULTATS_MAX}</span> premiers résultats sur <span className="donnee">{total}</span> pour {guillemets(court(q))}
            {FINE}: précisez la recherche pour voir les autres
          </>
        ) : (
          <>
            <span className="donnee">{total}</span> résultat{total > 1 ? "s" : ""} pour {guillemets(court(q))}
          </>
        )}
      </p>
      {[...Map.groupBy(resultats, (r) => r.formation)].map(([formation, duGroupe], i) => (
        <section key={formation} aria-labelledby={`resultats-${i}`} className="grid gap-2 pt-2">
          <h2 id={`resultats-${i}`} className="titre-carte text-ink-2">
            {formation}
          </h2>
          <Card className="gap-0 py-0">
            <ol>
              {duGroupe.map((r) => (
                <li key={r.cle} className="border-t border-line first:border-t-0">
                  <Link
                    href={r.href}
                    className="anneau-dedans flex items-start gap-3.5 px-5 py-4 transition-colors hover:bg-hover active:bg-hover active:duration-0"
                  >
                    <IconeResultat resultat={r} />
                    <ContenuResultat resultat={r} sansFormation />
                  </Link>
                </li>
              ))}
            </ol>
          </Card>
        </section>
      ))}
    </section>
  );
}
