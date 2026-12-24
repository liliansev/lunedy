import { ArrowLeft, CalendarCheck, ClipboardCheck, ExternalLink, GraduationCap } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { BoutonActionDeveloppement, MenuActionDeveloppement, StatutDansOrganisme } from "@/components/admin/equipe/developpement";
import { BoutonEvaluation, ProfilIntervenant, SupprimerEvaluation } from "@/components/admin/equipe/fiche-intervenant";
import { LIBELLES_COURTS_TYPE_DEVELOPPEMENT } from "@/components/admin/equipe/libelles-developpement";
import { EntetePage } from "@/components/admin/entete-page";
import { jourAvecAnnee, periode } from "@/components/admin/qualiopi/sessions/format";
import { Etat, type TonEtat } from "@/components/etat";
import { EtatVide } from "@/components/etat-vide";
import { OngletsVolets } from "@/components/onglets-volets";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { prisma } from "@/lib/db";
import { partiesParis } from "@/lib/heure-paris";
import { type Echeance, etatDeveloppement } from "@/lib/qualiopi/echeances-entretiens";
import { ficheIntervenant, profilComplet } from "@/lib/qualiopi/intervenants";
import { exigerAdmin, utilisateurCourant } from "@/lib/session";
import { formaterNombre, INSECABLE } from "@/lib/typographie";
import { premier } from "@/lib/validations/eleves";

export async function generateMetadata({ params }: PageProps<"/admin/equipe/[id]">): Promise<Metadata> {
  const utilisateur = await utilisateurCourant();
  if (utilisateur?.role !== "ADMIN") return { title: "Intervenant" };
  const { id } = await params;
  const compte = await prisma.user.findFirst({ where: { id, role: { in: ["ADMIN", "FORMATEUR"] } }, select: { name: true } });
  if (!compte) notFound();
  return { title: `${compte.name} · Équipe` };
}

const UNE_DECIMALE = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
const note = (n: number) => `${UNE_DECIMALE.format(n)}${INSECABLE}/${INSECABLE}5`;
const reponses = (n: number) => `${formaterNombre(n)}${INSECABLE}réponse${n > 1 ? "s" : ""}`;

// Fiche d'un intervenant (indicateur 21) dans l'ordre de l'indicateur, un volet chacun depuis le 2026-12-11
// (components/onglets-volets.tsx, `?onglet=`) : ses compétences (déterminées), les sessions qui lui sont confiées
// (mobilisées), son évaluation (satisfaction de ses stagiaires, calculée, et points d'évaluation notés par l'organisme),
// puis son développement (indicateur 22). Un point signale un profil à compléter ou une action de développement attendue. Comptes ADMIN et FORMATEUR seulement ; un élève donne une page introuvable.
export default function PageIntervenant({ params, searchParams }: PageProps<"/admin/equipe/[id]">) {
  return (
    <main className="mx-auto w-full max-w-page-fiche px-4 py-contenu sm:px-5">
      <div className="grid max-w-page-formulaire content-start gap-5">
        <Link href="/admin/equipe" className="cible-tactile relative inline-flex w-fit items-center gap-2 text-sm text-ink-2 transition-colors hover:text-ink">
          <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
          Équipe
        </Link>
        <Suspense fallback={<Squelette />}>
          <Fiche params={params} searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function Fiche({ params, searchParams }: Pick<PageProps<"/admin/equipe/[id]">, "params" | "searchParams">) {
  await exigerAdmin();
  await connection();
  const [{ id }, recherche] = await Promise.all([params, searchParams]);
  const fiche = await ficheIntervenant(id);
  if (!fiche) notFound();
  const p = fiche.profilIntervenant;
  const complet = profilComplet(p);
  const { satisfaction } = fiche;
  const dev = etatDeveloppement({ statut: p?.statut ?? null, embaucheLe: p?.embaucheLe ?? null }, fiche.actionsDeveloppement);
  const entretienTenu = fiche.actionsDeveloppement.some((a) => a.type === "ENTRETIEN_PARCOURS" || a.type === "ETAT_DES_LIEUX");
  // Ce qui demande une action dans Développement : le point de son onglet
  const developpementAFaire =
    dev.manque === "embauche" ||
    (dev.entretien !== null && dev.entretien.etat !== "a-venir") ||
    (dev.etatDesLieux !== null && dev.etatDesLieux.etat !== "a-venir") ||
    (dev.concerne && !dev.actionRecente);

  return (
    <>
      <EntetePage
        titre={fiche.name}
        description={
          <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              {fiche.role === "ADMIN" ? "Administrateur" : "Formateur"} · {fiche.email}
            </span>
            {complet ? null : <Etat ton="creux">Profil à compléter</Etat>}
          </span>
        }
      />

      <OngletsVolets
        etiquette="Volets de la fiche"
        initial={premier(recherche.onglet)}
        volets={[
          {
            cle: "competences",
            libelle: "Compétences",
            point: !complet,
            pointLu: "profil à compléter",
            contenu: (
              <>
                <div className="grid gap-0.5">
                  <h2 id="titre-competences" className="sr-only">
                    Compétences
                  </h2>
                  <p className="texte-meta text-ink-3">
                    Ce que l’organisme lui reconnaît
                    {p ? ` ·${INSECABLE}mis à jour le ${jourAvecAnnee(p.updatedAt)}` : null}
                  </p>
                </div>
                <Card variant="cadre" className="gap-0 overflow-clip py-0 dark:border-line-strong">
                  <ProfilIntervenant
                    userId={fiche.id}
                    profil={{
                      domaines: p?.domaines ?? "",
                      diplomes: p?.diplomes ?? "",
                      experience: p?.experience ?? "",
                      formation: p?.formation ?? "",
                      lienCv: p?.lienCv ?? "",
                    }}
                  />
                </Card>
                {p?.lienCv ? (
                  <a href={p.lienCv} target="_blank" rel="noopener noreferrer" className="lien texte-meta inline-flex w-fit items-center gap-1 text-ink-2">
                    Ouvrir le CV
                    <ExternalLink className="size-3" strokeWidth={1.75} aria-hidden="true" />
                    <span className="sr-only">(nouvel onglet)</span>
                  </a>
                ) : null}
              </>
            ),
          },
          {
            cle: "sessions",
            libelle: "Sessions",
            compteur: fiche.sessionsAnimees.length,
            contenu: (
              <>
                <h2 id="titre-sessions" className="sr-only">
                  Sessions confiées
                </h2>
                <Card variant="cadre" className="gap-0 py-0 dark:border-line-strong">
                  {fiche.sessionsAnimees.length ? (
                    <ul aria-label="Sessions confiées">
                      {fiche.sessionsAnimees.map((s) => {
                        const sat = satisfaction.parSession.get(s.id);
                        return (
                          <li key={s.id} className="grid min-w-0 gap-1 border-t border-line px-ligne py-3.5 first:border-t-0">
                            <Link
                              href={`/admin/sessions/${s.id}`}
                              className="relative min-w-0 truncate text-sm font-semibold text-ink hover:text-accent-text pointer-coarse:-my-3 pointer-coarse:py-3"
                            >
                              {s.nom}
                            </Link>
                            {/* Une ligne d'informations qui passe à la ligne au téléphone : formation, dates, puis la satisfaction de la
                          session (ou le nombre d'inscrits tant qu'aucun n'a répondu) */}
                            <span className="texte-meta text-pretty text-ink-3">
                              {s.formation.titre} ·{INSECABLE}
                              {periode(s.debut, s.fin)} ·{INSECABLE}
                              {sat ? (
                                <>
                                  <span className="font-medium text-ink-2 tabular-nums">{note(sat.moyenne)}</span> sur {reponses(sat.reponses)}
                                </>
                              ) : (
                                `${formaterNombre(s._count.inscriptions)}${INSECABLE}inscrit${s._count.inscriptions > 1 ? "s" : ""}`
                              )}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <EtatVide Icone={CalendarCheck} titre="Aucune session confiée" className="py-8">
                      Confiez-lui une session depuis la page Sessions
                    </EtatVide>
                  )}
                </Card>
              </>
            ),
          },
          {
            cle: "evaluation",
            libelle: "Évaluation",
            compteur: fiche.evaluationsRecues.length,
            contenu: (
              <>
                <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
                  <div className="grid gap-0.5">
                    <h2 id="titre-evaluation" className="sr-only">
                      Évaluation
                    </h2>
                    <p className="texte-meta text-ink-3">
                      {satisfaction.moyenne !== null ? (
                        <>
                          Satisfaction de ses stagiaires <span className="font-medium text-ink-2 tabular-nums">{note(satisfaction.moyenne)}</span> sur{" "}
                          {reponses(satisfaction.reponses)}, à la fin de la formation
                        </>
                      ) : (
                        "Pas encore de réponse de satisfaction sur ses sessions"
                      )}
                    </p>
                  </div>
                  <BoutonEvaluation intervenantId={fiche.id} nom={fiche.name} />
                </div>
                <Card variant="cadre" className="gap-0 py-0 dark:border-line-strong">
                  {fiche.evaluationsRecues.length ? (
                    <ul aria-label="Évaluations par l’organisme">
                      {fiche.evaluationsRecues.map((e) => (
                        <li
                          key={e.id}
                          className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 border-t border-line px-ligne py-3.5 first:border-t-0"
                        >
                          <div className="grid min-w-0 gap-1">
                            <p className="text-sm text-pretty whitespace-pre-line text-ink">{e.constat}</p>
                            <p className="texte-meta text-ink-3">
                              {jourAvecAnnee(e.date)} ·{INSECABLE}
                              {e.auteur}
                            </p>
                          </div>
                          <SupprimerEvaluation id={e.id} date={jourAvecAnnee(e.date)} />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <EtatVide Icone={ClipboardCheck} titre="Aucune évaluation notée" className="py-8">
                      Observation d’une séance, entretien ou bilan de session
                    </EtatVide>
                  )}
                </Card>
              </>
            ),
          },
          {
            cle: "developpement",
            libelle: "Développement",
            point: developpementAFaire,
            pointLu: "une action est attendue",
            compteur: fiche.actionsDeveloppement.length,
            contenu: (
              <>
                <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
                  <div className="grid gap-0.5">
                    <h2 id="titre-developpement" className="sr-only">
                      Développement
                    </h2>
                    <p className="texte-meta text-ink-3">Entretiens et formations, indicateur 22</p>
                  </div>
                  <BoutonActionDeveloppement personneId={fiche.id} type={p?.statut === "SALARIE" && !entretienTenu ? "ENTRETIEN_PARCOURS" : "FORMATION"} />
                </div>
                <Card variant="cadre" className="gap-0 py-0 dark:border-line-strong">
                  <div className="grid grid-cols-[minmax(0,1fr)] gap-3 border-b border-line px-4 py-4">
                    <StatutDansOrganisme userId={fiche.id} statut={p?.statut ?? null} embaucheLe={p?.embaucheLe ? partiesParis(p.embaucheLe).jour : ""} />
                    {/* Échéances : seulement ce qui demande une action, ou la prochaine date pour un salarié */}
                    {dev.manque === "embauche" || dev.entretien || (dev.concerne && !dev.actionRecente) ? (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                        {dev.manque === "embauche" ? <Etat ton="creux">Date d’embauche à renseigner</Etat> : null}
                        {dev.entretien ? <LigneEcheance quoi="Entretien" e={dev.entretien} /> : null}
                        {dev.etatDesLieux && dev.etatDesLieux.etat !== "a-venir" ? <LigneEcheance quoi="État des lieux" e={dev.etatDesLieux} /> : null}
                        {dev.concerne && !dev.actionRecente ? <Etat ton="attention">Aucune action depuis 12{INSECABLE}mois</Etat> : null}
                      </div>
                    ) : null}
                  </div>
                  {fiche.actionsDeveloppement.length ? (
                    <ul aria-label="Actions de développement">
                      {fiche.actionsDeveloppement.map((a) => {
                        const resume = `${LIBELLES_COURTS_TYPE_DEVELOPPEMENT[a.type]} du ${jourAvecAnnee(a.date)}`;
                        return (
                          <li
                            key={a.id}
                            className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 border-t border-line px-ligne py-3.5 first:border-t-0"
                          >
                            <div className="grid min-w-0 gap-1">
                              <p className="text-sm font-medium text-pretty text-ink">{a.intitule}</p>
                              {a.detail ? <p className="text-sm text-pretty whitespace-pre-line text-ink-2">{a.detail}</p> : null}
                              <p className="texte-meta text-pretty text-ink-3">
                                {LIBELLES_COURTS_TYPE_DEVELOPPEMENT[a.type]} ·{INSECABLE}
                                {jourAvecAnnee(a.date)}
                                {a.type === "ENTRETIEN_PARCOURS" || a.type === "ETAT_DES_LIEUX" ? (
                                  <>
                                    {` ·${INSECABLE}`}
                                    {a.compteRenduRemis ? "compte rendu remis" : <span className="font-medium text-warn-text">compte rendu non remis</span>}
                                  </>
                                ) : null}
                                {a.lien ? (
                                  <>
                                    {` ·${INSECABLE}`}
                                    <a
                                      href={a.lien}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="lien relative inline-flex cible-tactile items-center gap-1 text-ink-2"
                                    >
                                      Document
                                      <ExternalLink className="size-3" strokeWidth={1.75} aria-hidden="true" />
                                      <span className="sr-only">(nouvel onglet)</span>
                                    </a>
                                  </>
                                ) : null}
                              </p>
                            </div>
                            <MenuActionDeveloppement
                              personneId={fiche.id}
                              resume={resume}
                              action={{
                                id: a.id,
                                type: a.type,
                                date: partiesParis(a.date).jour,
                                intitule: a.intitule,
                                detail: a.detail ?? "",
                                lien: a.lien ?? "",
                                compteRenduRemis: a.compteRenduRemis,
                              }}
                            />
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <EtatVide Icone={GraduationCap} titre="Aucune action notée" className="py-8">
                      Entretien, formation suivie, échange de pratiques
                    </EtatVide>
                  )}
                </Card>
              </>
            ),
          },
        ]}
      />
    </>
  );
}

const TON_ECHEANCE: Record<Echeance["etat"], TonEtat> = { "en-retard": "erreur", bientot: "attention", "a-venir": "neutre" };

// « Prochain entretien avant le 14 nov. 2030 », « Entretien en retard depuis le … », « Entretien à prévoir avant le … »
function LigneEcheance({ quoi, e }: { quoi: string; e: Echeance }) {
  const jour = jourAvecAnnee(e.le);
  const texte = e.etat === "en-retard" ? `${quoi} en retard` : e.etat === "bientot" ? `${quoi} à prévoir` : `Prochain ${quoi.toLowerCase()}`;
  return (
    <Etat ton={TON_ECHEANCE[e.etat]} detail={e.etat === "en-retard" ? `depuis le ${jour}` : `avant le ${jour}`}>
      {texte}
    </Etat>
  );
}

function Squelette() {
  return (
    <div className="grid gap-5" aria-busy="true">
      <p className="sr-only" role="status">
        Chargement de la fiche…
      </p>
      <div className="grid gap-2">
        <Skeleton className="h-8 w-64 max-w-full" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <Skeleton className="h-5 w-32" />
      <Skeleton className="h-[520px] w-full rounded-panneau" />
      <Skeleton className="h-5 w-40" />
      <Skeleton className="h-32 w-full rounded-panneau" />
    </div>
  );
}
