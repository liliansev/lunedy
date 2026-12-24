import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { FormulaireReclamation } from "@/app/(eleve)/reclamation/formulaire-reclamation";
import { BADGE_STATUT_RECLAMATION, LIBELLES_STATUT_RECLAMATION } from "@/components/admin/qualiopi/reclamations/libelles";
import { EntetePageEleve } from "@/components/eleve/entete-page-eleve";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { reclamationsEleve, sessionsEleve } from "@/lib/qualiopi/reclamations";
import { exigerUtilisateur } from "@/lib/session";
import { dateInsecable, FINE, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Signaler une difficulté" };

const DATE = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "long", year: "numeric" });
const date = (d: Date) => dateInsecable(DATE.format(d));

// Réclamation d'un stagiaire (indicateur 31 de Qualiopi), ouverte depuis la page d'aide : le formulaire, puis ses
// réclamations avec leur statut, la réponse de l'équipe et les dates. Un formulaire : largeur de formulaire (880 px), et
// un retour vers l'aide, d'où l'on vient.
export default async function PageReclamation() {
  const utilisateur = await exigerUtilisateur();
  const [sessions, reclamations] = await Promise.all([sessionsEleve(utilisateur.id), reclamationsEleve(utilisateur.id)]);

  return (
    <main className="grid mx-auto w-full max-w-page-formulaire content-start gap-carte px-page py-page">
      <div className="grid justify-items-start gap-3">
        <Link href="/aide" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ml-3")}>
          <ArrowLeft data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
          Aide
        </Link>
        <EntetePageEleve className="w-full" titre="Signaler une difficulté" chapo="Un souci pendant votre formation" />
      </div>

      <section aria-labelledby="titre-formulaire" className="grid gap-3">
        <h2 id="titre-formulaire" className="sr-only">
          Nouvelle réclamation
        </h2>
        <Card className="gap-0 px-5 py-5 sm:px-6">
          <FormulaireReclamation sessions={sessions.map((s) => ({ id: s.id, libelle: `${s.formation.titre} · ${s.nom}` }))} />
        </Card>
      </section>

      {reclamations.length ? (
        <section aria-labelledby="titre-mes-reclamations" className="grid gap-3 pt-2">
          <h2 id="titre-mes-reclamations" className="titre-section">
            Vos réclamations
          </h2>
          <ol className="grid gap-3">
            {reclamations.map((r) => (
              <li key={r.id}>
                <Card className="gap-3 px-5 py-4 sm:px-6">
                  <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                    <h3 className="titre-carte min-w-0 text-pretty break-words">{r.objet}</h3>
                    <Badge variant={BADGE_STATUT_RECLAMATION[r.statut]}>{LIBELLES_STATUT_RECLAMATION[r.statut]}</Badge>
                  </div>
                  <p className="texte-meta text-ink-3">
                    Envoyée le {date(r.createdAt)}
                    {r.session ? ` · ${r.session.formation.titre}, ${r.session.nom}` : null}
                    {r.traiteeLe ? ` · traitée le ${date(r.traiteeLe)}` : null}
                  </p>
                  <p className="text-[0.9375rem] whitespace-pre-line text-pretty text-ink-2">{r.message}</p>
                  {r.reponse ? (
                    <div className="grid gap-1 rounded-lg border border-line bg-surface-2 px-3.5 py-3">
                      <p className="texte-meta font-medium text-ink-2">Réponse de l’équipe{FINE}:</p>
                      <p className="text-[0.9375rem] whitespace-pre-line text-pretty text-ink">{typographie(r.reponse)}</p>
                    </div>
                  ) : (
                    <p className="texte-meta text-ink-3">{r.statut === "OUVERTE" ? "En attente de lecture par l’équipe" : "L’équipe s’en occupe"}</p>
                  )}
                </Card>
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </main>
  );
}
