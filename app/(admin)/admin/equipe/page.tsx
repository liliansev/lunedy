import { ClipboardCheck, UsersRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { type ReactNode, Suspense } from "react";
import { BoutonAjouterMembre, MenuMembre } from "@/components/admin/equipe/equipe";
import { SqueletteEquipe } from "@/components/admin/equipe/squelette";
import { EntetePage } from "@/components/admin/entete-page";
import { Etat } from "@/components/etat";
import { EtatVide } from "@/components/etat-vide";
import { Badge } from "@/components/ui/badge";
import { cardVariants } from "@/components/ui/card";
import { listeEquipe, type MembreEquipe } from "@/lib/equipe";
import { etatDeveloppementEquipe } from "@/lib/qualiopi/developpement";
import type { EtatDeveloppement } from "@/lib/qualiopi/echeances-entretiens";
import { exigerAdmin } from "@/lib/session";
import { formaterNombre } from "@/lib/typographie";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Équipe" };

// Équipe de l'organisme (pack Qualiopi) : les formateurs, qui voient et émargent les sessions qui leur sont confiées
// (espace /formateur), les jurés des épreuves de certification, qui notent et signent leurs passages (espace /jury), puis
// les administrateurs. Le nom d'un formateur ou d'un administrateur mène à la fiche de l'intervenant (/admin/equipe/[id],
// indicateur 21 : compétences, sessions, évaluation) ; un juré extérieur n'en a pas (la fiche exige ADMIN ou
// FORMATEUR). « Ajouter un formateur » et « Inviter un juré » créent le compte ou y passent un élève ; le menu d'un
// formateur ou d'un juré renvoie son lien ou lui retire le rôle. Un administrateur ne se modifie pas ici.
export default function PageEquipe() {
  return (
    <main className="mx-auto w-full max-w-page-fiche px-4 py-contenu sm:px-5">
      {/* Colonne étroite ancrée à gauche du cadre des Réglages, dont Équipe est un onglet depuis le 2026-12-06 : même
          bord gauche que « Général » (repasse du 2026-12-05). */}
      <div className="grid max-w-page-formulaire content-start gap-5">
        <Suspense fallback={<SqueletteEquipe />}>
          <Equipe />
        </Suspense>
      </div>
    </main>
  );
}

async function Equipe() {
  const admin = await exigerAdmin();
  await connection();
  const [membres, developpement] = await Promise.all([listeEquipe(), etatDeveloppementEquipe()]);
  const dev = new Map(developpement.map((d) => [d.id, d]));
  const admins = membres.filter((m) => m.role === "ADMIN");
  const formateurs = membres.filter((m) => m.role === "FORMATEUR");
  const jures = membres.filter((m) => m.role === "JURY");

  return (
    <>
      {/* Une liste vide porte son propre bouton, dans son état vide : l'en-tête ne le répète pas (équipe vide : quatre
          boutons pour deux actions, 2026-12-16). */}
      <EntetePage
        titre="Équipe"
        action={
          jures.length || formateurs.length ? (
            <>
              {jures.length ? <BoutonAjouterMembre role="JURY" entete /> : null}
              {formateurs.length ? <BoutonAjouterMembre role="FORMATEUR" entete /> : null}
            </>
          ) : undefined
        }
      />

      <section aria-labelledby="titre-formateurs" className="grid gap-2.5">
        <h2 id="titre-formateurs" className="titre-carte text-ink">
          Formateurs {formateurs.length ? <span className="donnee text-sm font-normal text-ink-3">{formaterNombre(formateurs.length)}</span> : null}
        </h2>
        <div className={cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong")}>
          {formateurs.length ? (
            <ul aria-label="Formateurs">
              {formateurs.map((m) => (
                <Ligne
                  key={m.id}
                  m={m}
                  dev={dev.get(m.id)}
                  action={<MenuMembre id={m.id} nom={m.nom} role="FORMATEUR" sessions={m.sessions} passages={m.passagesNonSignes} />}
                />
              ))}
            </ul>
          ) : (
            <EtatVide Icone={UsersRound} titre="Aucun formateur pour l’instant" className="py-8" action={<BoutonAjouterMembre role="FORMATEUR" />}>
              Confiez-leur des sessions à émarger
            </EtatVide>
          )}
        </div>
      </section>

      {/* Jurés des épreuves de certification (rôle JURY) : un formateur ou un administrateur peut aussi être désigné juré
          d'un passage sans figurer ici */}
      <section aria-labelledby="titre-jures" className="grid gap-2.5">
        <h2 id="titre-jures" className="titre-carte text-ink">
          Jurés {jures.length ? <span className="donnee text-sm font-normal text-ink-3">{formaterNombre(jures.length)}</span> : null}
        </h2>
        <div className={cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong")}>
          {jures.length ? (
            <ul aria-label="Jurés">
              {jures.map((m) => (
                <Ligne key={m.id} m={m} action={<MenuMembre id={m.id} nom={m.nom} role="JURY" sessions={m.sessions} passages={m.passagesNonSignes} />} />
              ))}
            </ul>
          ) : (
            <EtatVide Icone={ClipboardCheck} titre="Aucun juré pour l’instant" className="py-8" action={<BoutonAjouterMembre role="JURY" />}>
              Ils notent les épreuves de certification
            </EtatVide>
          )}
        </div>
      </section>

      <section aria-labelledby="titre-admins" className="grid gap-2.5">
        <h2 id="titre-admins" className="titre-carte text-ink">
          Administrateurs <span className="donnee text-sm font-normal text-ink-3">{formaterNombre(admins.length)}</span>
        </h2>
        <div className={cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong")}>
          <ul aria-label="Administrateurs">
            {admins.map((m) => (
              <Ligne key={m.id} m={m} dev={dev.get(m.id)} vous={m.id === admin.id} />
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}

function Ligne({ m, dev, action, vous = false }: { m: MembreEquipe; dev?: EtatDeveloppement; action?: ReactNode; vous?: boolean }) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-t border-line px-ligne py-3.5 first:border-t-0">
      <div className="grid min-w-0 gap-1">
        <span className="flex min-w-0 items-center gap-2">
          {/* La fiche d'intervenant exige ADMIN ou FORMATEUR : un juré n'a que son nom */}
          {m.role === "JURY" ? (
            <span className="min-w-0 truncate text-sm font-semibold text-ink">{m.nom}</span>
          ) : (
            <Link
              href={`/admin/equipe/${m.id}`}
              className="relative min-w-0 truncate text-sm font-semibold text-ink hover:text-accent-text pointer-coarse:-my-3 pointer-coarse:py-3"
            >
              {m.nom}
            </Link>
          )}
          {vous ? <Badge variant="neutre">Vous</Badge> : null}
        </span>
        <span className="texte-meta flex flex-wrap items-center gap-x-3.5 gap-y-1 text-ink-3">
          <span className="min-w-0 truncate">{m.email}</span>
          {m.role === "FORMATEUR" ? (
            <>
              <span>
                <span className="donnee text-ink-2">{formaterNombre(m.sessions)}</span> {m.sessions > 1 ? "sessions confiées" : "session confiée"}
              </span>
              {/* Seule l'exception se dit : un compte activé est la règle */}
              {m.connecte ? null : <Etat ton="creux">Invitation en attente</Etat>}
            </>
          ) : null}
          {m.role === "JURY" ? (
            <>
              <span>
                <span className="donnee text-ink-2">{formaterNombre(m.passages)}</span> {m.passages > 1 ? "passages" : "passage"}
                {m.passagesNonSignes ? (
                  <>
                    , dont <span className="donnee text-ink-2">{formaterNombre(m.passagesNonSignes)}</span> à signer
                  </>
                ) : null}
              </span>
              {m.connecte ? null : <Etat ton="creux">Invitation en attente</Etat>}
            </>
          ) : null}
          {/* Profil de compétences (indicateur 21) : à compléter dès qu'une session est confiée, ou pour un formateur */}
          {!m.profilComplet && (m.role === "FORMATEUR" || m.sessions > 0) ? <Etat ton="creux">Profil à compléter</Etat> : null}
          {/* Développement (indicateur 22) : le statut à dire, puis l'entretien de parcours d'un salarié s'il est dû */}
          {dev?.manque === "statut" ? <Etat ton="creux">Statut à préciser</Etat> : null}
          {dev?.entretien?.etat === "en-retard" ? <Etat ton="erreur">Entretien en retard</Etat> : null}
          {dev?.entretien?.etat === "bientot" ? <Etat ton="attention">Entretien à prévoir</Etat> : null}
        </span>
      </div>
      {action ?? <span />}
    </li>
  );
}
