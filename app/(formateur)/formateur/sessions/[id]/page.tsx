import { Accessibility, ArrowLeft, ChevronDown, Download, UserCheck, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { buttonVariants } from "@/components/admin/controles";
import { EntetePage } from "@/components/admin/entete-page";
import {
  heure,
  heureFermeture,
  heures as ecrireHeures,
  jourAvecAnnee,
  jourSemaine,
  periode,
  phraseOuverture,
  plageHoraire,
} from "@/components/admin/qualiopi/sessions/format";
import { alerteSansSalle, momentCreneau, versSallesLigne } from "@/components/admin/qualiopi/sessions/reunions-creneau";
import { OngletsSession } from "@/components/admin/qualiopi/sessions/onglets";
import { Etat, type TonEtat } from "@/components/etat";
import { EtatVide } from "@/components/etat-vide";
import { type CreneauFormateurLigne, EmargementFormateur } from "@/components/formateur/emargement-formateur";
import { SqueletteSessionFormateur } from "@/components/formateur/squelettes";
import { cardVariants } from "@/components/ui/card";
import { ilYa } from "@/lib/date-relative";
import { prisma } from "@/lib/db";
import { partiesParis } from "@/lib/heure-paris";
import { fenetreSignature } from "@/lib/qualiopi/emargement-regles";
import { sessionPourFormateur, type SessionPourFormateur } from "@/lib/qualiopi/formateur";
import { JOURS_SANS_ACTIVITE, stagiairesSansActivite, type StagiaireARelancer } from "@/lib/qualiopi/suivi";
import { exigerFormateur, peutAnimerSession, utilisateurReel } from "@/lib/session";
import { FINE, formaterNombre, INSECABLE, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { premier } from "@/lib/validations/eleves";
import { LIBELLES_MODALITE, LIBELLES_STATUT_INSCRIPTION } from "@/lib/validations/qualiopi";

export async function generateMetadata({ params }: PageProps<"/formateur/sessions/[id]">): Promise<Metadata> {
  const [{ id }, utilisateur] = await Promise.all([params, utilisateurReel()]);
  if (!(await peutAnimerSession(utilisateur, id))) return { title: "Session" };
  const session = await prisma.sessionFormation.findUnique({ where: { id }, select: { nom: true } });
  return { title: session ? `${session.nom} · Session` : "Session" };
}

const ONGLETS = ["stagiaires", "emargement", "suivi"] as const;

const TON_STATUT: Record<SessionPourFormateur["stagiaires"][number]["statut"], TonEtat> = {
  INSCRIT: "creux",
  EN_COURS: "succes",
  TERMINEE: "neutre",
  // Neutre, comme dans l'espace du stagiaire : le rouge reste aux erreurs
  ABANDON: "erreur",
};

export default function PageSessionFormateur({ params, searchParams }: PageProps<"/formateur/sessions/[id]">) {
  return (
    <main className="mx-auto grid w-full max-w-page-fiche grid-cols-1 content-start gap-5 px-4 py-contenu max-sm:gap-3 sm:px-5">
      <Link href="/formateur" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ml-3 w-fit")}>
        <ArrowLeft data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
        Mes sessions
      </Link>
      <Suspense fallback={<SqueletteSessionFormateur />}>
        <Session params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

// Repères de la session : en ligne sous le titre sur ordinateur, repliés sous une ligne de résumé au téléphone
function Reperes({ s, moi, className }: { s: SessionPourFormateur; moi: string; className: string }) {
  return (
    <dl className={cn("texte-meta text-ink-3", className)}>
      <div className="flex min-w-0 gap-1.5">
        <dt className="flex-none">Formation</dt>
        <dd className="min-w-0 text-ink-2">{typographie(s.formation)}</dd>
      </div>
      {s.horaires ? (
        <div className="flex min-w-0 gap-1.5">
          <dt className="flex-none">Horaires</dt>
          <dd className="text-ink-2">{typographie(s.horaires)}</dd>
        </div>
      ) : null}
      {s.dureeHeures !== null ? (
        <div className="flex min-w-0 gap-1.5">
          <dt className="flex-none">Durée prévue</dt>
          <dd className="text-ink-2">{ecrireHeures(s.dureeHeures)}</dd>
        </div>
      ) : null}
      {s.lieu ? (
        <div className="flex min-w-0 gap-1.5">
          <dt className="flex-none">Lieu</dt>
          <dd className="text-ink-2">{typographie(s.lieu)}</dd>
        </div>
      ) : null}
      {s.lienVisio ? (
        <div className="flex min-w-0 gap-1.5">
          <dt className="flex-none">Classe virtuelle</dt>
          <dd className="min-w-0 truncate pointer-coarse:-my-3.5 pointer-coarse:py-3.5">
            <a href={s.lienVisio} target="_blank" rel="noopener noreferrer" className="relative cible-tactile text-accent-text hover:underline">
              Rejoindre la classe virtuelle
            </a>
          </dd>
        </div>
      ) : null}
      {/* La personne connectée se connaît : la ligne ne s'écrit que si la session a quelqu'un d'autre (ou personne) */}
      {s.formateurs.some((f) => f.id !== moi) || !s.formateurs.length ? (
        <div className="flex min-w-0 gap-1.5">
          <dt className="flex-none">{s.formateurs.length > 1 ? "Formateurs" : "Formateur"}</dt>
          <dd className="min-w-0 text-ink-2">
            {s.formateurs.map((f) => (f.referent && s.formateurs.length > 1 ? `${f.nom} (référent)` : f.nom)).join(", ") || "Aucun"}
          </dd>
        </div>
      ) : null}
    </dl>
  );
}

async function Session({ params, searchParams }: PageProps<"/formateur/sessions/[id]">) {
  const utilisateur = await exigerFormateur();
  await connection();
  const [{ id }, recherche] = await Promise.all([params, searchParams]);
  // Une session qui n'est pas confiée à ce formateur : introuvable, comme une session supprimée
  if (!(await peutAnimerSession(utilisateur, id))) notFound();
  const maintenant = new Date();
  const [s, inactifs] = await Promise.all([sessionPourFormateur(id, utilisateur, maintenant), stagiairesSansActivite(id, maintenant)]);
  if (!s) notFound();

  // Référent de la session (ou admin) : il organise les créneaux, les affectations et les salles
  const organise = utilisateur.role === "ADMIN" || s.formateurs.some((f) => f.id === utilisateur.id && f.referent);
  const creneaux: CreneauFormateurLigne[] = s.creneaux.map((c) => ({
    id: c.id,
    jour: jourSemaine(c.debut),
    plage: plageHoraire(c.debut, c.fin),
    intitule: c.intitule,
    live: c.live,
    etat: c.etat,
    ouvert: c.ouvert,
    peutSigner: c.peutSigner,
    formateurs: c.formateurs.map((f) => ({ id: f.id, nom: f.nom, le: `${jourAvecAnnee(f.le)} à ${heure(f.le)}` })),
    restants: c.restants,
    ouvre: heure(fenetreSignature(c, s.fenetre).ouvre),
    ouverture: phraseOuverture(c, s.fenetre),
    nonAttendus: c.nonAttendus,
    absences: c.absences,
    signatures: c.signatures,
    // Même règle que peutSignerCreneau (lib/qualiopi/affectations.ts), que l'action revérifie
    aMoi: utilisateur.role === "ADMIN" || c.attendus.some((f) => f.id === utilisateur.id),
    moment: momentCreneau(c, maintenant),
    ferme: heureFermeture(c, s.fenetre, maintenant),
    salles: versSallesLigne(c.salles),
    alertes:
      organise && c.fin > maintenant
        ? alerteSansSalle(
            c.salles,
            s.stagiaires.filter((st) => st.statut !== "ABANDON" && !c.nonAttendus.includes(st.id)).map((st) => ({ id: st.id, nom: st.nom })),
          )
        : [],
    valeurs: {
      jour: partiesParis(c.debut).jour,
      debut: partiesParis(c.debut).heure,
      fin: partiesParis(c.fin).heure,
      intitule: c.intitule ?? "",
      evenementId: "",
      formateursIds: c.affectes,
      salles: c.sallesPropres,
    },
  }));
  const aSigner = creneaux.filter((c) => c.etat === "a_signer").length;
  const demande = premier(recherche.onglet);
  const initial = ONGLETS.find((o) => o === demande) ?? (aSigner ? "emargement" : "stagiaires");

  return (
    <>
      {/* La formation passe dans les détails, sous le titre. Sans `download` : le serveur répond en pièce jointe, et
          une erreur s'affiche en clair au lieu d'« Échec du téléchargement ». */}
      <EntetePage
        titre={typographie(s.nom)}
        description={<span className="@max-[559px]:hidden">{`${periode(s.debut, s.fin)} · ${LIBELLES_MODALITE[s.modalite]}`}</span>}
        action={
          <a
            href={`/api/qualiopi/sessions/${s.id}/emargement`}
            aria-label="Feuille d’émargement"
            className={cn(buttonVariants({ variant: "outline" }), "relative cible-tactile")}
          >
            <Download strokeWidth={1.75} aria-hidden="true" />
            <span>
              Feuille<span className="@max-[560px]:hidden"> d’émargement</span>
            </span>
          </a>
        }
      />
      <details className="group/reperes -mt-4 @min-[560px]:hidden">
        <summary className="texte-meta flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-ink-3 [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 truncate">{`${periode(s.debut, s.fin)} · ${LIBELLES_MODALITE[s.modalite]} · ${typographie(s.formation)}`}</span>
          <ChevronDown className="size-4 flex-none transition-transform duration-150 group-open/reperes:rotate-180" strokeWidth={1.75} aria-hidden="true" />
        </summary>
        <Reperes s={s} moi={utilisateur.id} className="grid gap-1 pb-2" />
      </details>
      <Reperes s={s} moi={utilisateur.id} className="-mt-2 flex flex-wrap gap-x-5 gap-y-1 @max-[559px]:hidden" />

      <OngletsSession
        initial={initial}
        onglets={[
          { cle: "stagiaires", libelle: "Stagiaires", compteur: s.stagiaires.length, contenu: <Stagiaires s={s} /> },
          {
            cle: "emargement",
            libelle: "Émargement",
            point: aSigner > 0,
            pointLu: aSigner > 1 ? `${aSigner} créneaux à signer` : "un créneau à signer",
            contenu: (
              <EmargementFormateur
                sessionId={s.id}
                nom={utilisateur.nom}
                organise={organise}
                ouvrir={premier(recherche.signer)}
                formateurs={s.formateurs}
                jourParDefaut={partiesParis(s.debut > maintenant ? s.debut : maintenant).jour}
                creneaux={creneaux}
                stagiaires={s.stagiaires.map((st) => ({
                  id: st.id,
                  nom: st.nom,
                  actif: st.statut !== "ABANDON",
                  signatures: Object.fromEntries(Object.entries(st.signatures).map(([c, d]) => [c, heure(d)])),
                }))}
              />
            ),
          },
          { cle: "suivi", libelle: "Suivi", compteur: inactifs.length || undefined, contenu: <Suivi inactifs={inactifs} maintenant={maintenant} /> },
        ]}
      />
    </>
  );
}

// Stagiaires, en lecture : nom, statut, présence aux créneaux passés, besoins d'adaptation (indicateur 26)
function Stagiaires({ s }: { s: SessionPourFormateur }) {
  const passes = s.creneaux.filter((c) => c.ouvert);
  return (
    <div className={cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong")}>
      {s.stagiaires.length ? (
        <ul aria-label="Stagiaires de la session">
          {s.stagiaires.map((st) => {
            const attendus = passes.filter((c) => st.signatures[c.id] || !c.nonAttendus.includes(st.id));
            const presents = attendus.filter((c) => st.signatures[c.id]).length;
            return (
              <li key={st.id} className="grid gap-1.5 border-t border-line px-ligne py-3.5 first:border-t-0">
                {/* Au téléphone, l'état passe toujours sous le nom : laissé au retour à la ligne, il y passait pour un nom sur deux, selon sa longueur. */}
                <div className="grid gap-y-1 sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-4">
                  <span className="min-w-0 truncate text-sm font-semibold text-ink">{st.nom}</span>
                  <span className="texte-meta flex flex-wrap items-center gap-x-3.5 gap-y-1 text-ink-3">
                    <Etat ton={TON_STATUT[st.statut]}>{LIBELLES_STATUT_INSCRIPTION[st.statut]}</Etat>
                    {attendus.length ? (
                      <span>
                        <span className="text-ink-2 tabular-nums">
                          {formaterNombre(presents)}/{formaterNombre(attendus.length)}
                        </span>{" "}
                        {attendus.length > 1 ? "créneaux signés" : "créneau signé"}
                      </span>
                    ) : (
                      <span>Aucun créneau à ce jour</span>
                    )}
                  </span>
                </div>
                {st.besoinsAdaptation ? (
                  <p className="flex max-w-texte items-start gap-2 rounded-md bg-surface-2 px-2.5 py-1.5 text-sm text-ink-2">
                    <Accessibility className="mt-0.5 size-4 flex-none text-ink" strokeWidth={1.75} aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="font-medium text-ink">Besoins d’adaptation{FINE}:</span> {typographie(st.besoinsAdaptation)}
                    </span>
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <EtatVide Icone={Users} titre="Aucun stagiaire inscrit" className="py-8">
          L’organisme les inscrit à la session
        </EtatVide>
      )}
    </div>
  );
}

// Suivi des inactifs (indicateur 12), en lecture : la relance par e-mail reste à l'administration
function Suivi({ inactifs, maintenant }: { inactifs: StagiaireARelancer[]; maintenant: Date }) {
  return (
    <>
      <div className="grid gap-0.5">
        <h2 className="titre-carte text-ink">Sans activité</h2>
        <p className="texte-meta text-ink-3">
          Stagiaires en formation sans activité depuis {JOURS_SANS_ACTIVITE}
          {INSECABLE}jours
        </p>
      </div>
      <div className={cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong")}>
        {inactifs.length ? (
          <ul aria-label="Stagiaires sans activité">
            {inactifs.map((st) => (
              <li key={st.inscriptionId} className="grid gap-0.5 border-t border-line px-ligne py-3.5 first:border-t-0">
                <span className="truncate text-sm font-semibold text-ink">{st.nom}</span>
                <span className="texte-meta text-ink-3">
                  {st.derniereActivite ? `Dernière activité ${ilYa(st.derniereActivite, maintenant)}` : "Aucune activité"}
                  {st.derniereRelance ? ` · relancé par l’organisme ${ilYa(st.derniereRelance, maintenant)}` : ""}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <EtatVide Icone={UserCheck} titre="Personne d’inactif" className="py-8">
            Les stagiaires en cours sont actifs
          </EtatVide>
        )}
      </div>
    </>
  );
}
