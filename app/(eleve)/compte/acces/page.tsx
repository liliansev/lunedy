import { KeyRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { CorpsOnglet, TeteOnglet } from "@/components/eleve/compte/section-compte";
import { etatDeLAcces } from "@/components/eleve/etat-acces";
import { LigneActions, LigneLien, Liste, TuileIcone } from "@/components/eleve/liste";
import { PastilleFormation } from "@/components/eleve/pastille-formation";
import { Calendrier } from "@/components/icones";
import { Etat, type TonEtat } from "@/components/etat";
import { EtatVide } from "@/components/etat-vide";
import { buttonVariants } from "@/components/ui/button";
import { cardVariants } from "@/components/ui/card";
import { lireCompte } from "@/lib/compte";
import { marque } from "@/lib/marque";
import { accesAuxLives, voitLesLives } from "@/lib/public-lives";
import { exigerUtilisateur } from "@/lib/session";

export const metadata: Metadata = { title: "Mes accès" };

function EtatAcces({ etat }: { etat: { ton: TonEtat; texte: string } }) {
  return <Etat ton={etat.ton}>{etat.texte}</Etat>;
}

// Le Lab et l'accès aux lives : la ligne mène aux lives quand l'élève en voit (lib/public-lives.ts, voitLesLives) ;
// sinon elle dit seulement l'état de l'accès.
function LigneLives({ titre, etat, lien }: { titre: string; etat: { ton: TonEtat; texte: string }; lien: boolean }) {
  const visuel = (
    <TuileIcone>
      <Calendrier />
    </TuileIcone>
  );
  if (!lien) return <LigneActions visuel={visuel} titre={titre} sous={<EtatAcces etat={etat} />} />;
  return <LigneLien href="/evenements" visuel={visuel} titre={titre} sous={<EtatAcces etat={etat} />} />;
}

// Onglet « Accès » de Mon compte (2026-12-11) : une ligne par accès (2026-12-10, mêmes lignes que l'accueil,
// components/eleve/liste.tsx) : la pastille de la formation (une tuile pour le Lab et les lives), le titre, puis l'état de
// l'accès et son échéance (« Accès jusqu'au 3 déc. », « Accès à vie ») ; rien d'autre (décision du 2026-11-13 : l'avancée
// se lit sur l'accueil et la page de la formation). Toute la ligne mène à sa page. L'aperçu de « Voir en tant que »
// s'applique ici (lib/apercu.ts) : l'admin voit les accès de l'élève regardé.
export default async function PageAcces() {
  const utilisateur = await exigerUtilisateur();
  // Les lives sont un accès comme un autre (lib/public-lives.ts) : la ligne « Lives » dit jusqu'à quand. En cas d'échec
  // de lecture, la page s'en passe.
  const [compte, lives, voitLives] = await Promise.all([
    lireCompte(utilisateur.id),
    accesAuxLives(utilisateur.id).catch(() => null),
    voitLesLives(utilisateur).catch(() => false),
  ]);
  // Le Lab : « Abonnement actif » seulement quand un abonnement Stripe relié le renouvelle (lib/compte.ts). Absent
  // quand la fonction est coupée (FONCTION_LAB, lib/marque.ts).
  const etatLab =
    !compte.lab || !marque.lab
      ? null
      : compte.lab.fin
        ? etatDeLAcces({ etat: "jusquau", fin: compte.lab.fin })
        : { ton: "succes" as const, texte: compte.lab.abonnement ? "Abonnement actif" : "Accès actif" };
  const etatLives = !lives ? null : lives.fin ? etatDeLAcces({ etat: "jusquau", fin: lives.fin }) : { ton: "succes" as const, texte: "Accès actif" };

  return (
    <CorpsOnglet>
      <TeteOnglet titre="Accès" />
      {etatLab || etatLives || compte.formations.length ? (
        <Liste aria-label="Mes accès">
          {etatLab ? <LigneLives titre="Le Lab" etat={etatLab} lien={voitLives} /> : null}
          {etatLives ? <LigneLives titre="Lives" etat={etatLives} lien={voitLives} /> : null}
          {compte.formations.map((f) => (
            <LigneLien
              key={f.id}
              href={`/formations/${f.slug}`}
              visuel={<PastilleFormation titre={f.titre} motTitre={f.motTitre} couleur={f.couleur} terminee={f.progression >= 100} />}
              titre={f.titre}
              sous={<EtatAcces etat={etatDeLAcces(f.acces)} />}
            />
          ))}
        </Liste>
      ) : (
        <div className={cardVariants()}>
          <EtatVide
            Icone={KeyRound}
            titre="Aucun accès pour l’instant"
            action={
              <Link href="/" className={buttonVariants({ variant: "outline" })}>
                Revenir à l’accueil
              </Link>
            }
          >
            Vos formations apparaîtront ici
          </EtatVide>
        </div>
      )}
    </CorpsOnglet>
  );
}
