import { BarChart3, ChevronDown, ClipboardCheck, Download, FileArchive, FileText, HeartPulse, UserCheck } from "lucide-react";
import Link from "next/link";
import { etatConvention, heure, jourAvecAnnee } from "@/components/admin/qualiopi/sessions/format";
import { BoutonRelancer } from "@/components/admin/qualiopi/sessions/suivi";
import { Etat } from "@/components/etat";
import { EtatVide } from "@/components/etat-vide";
import { Badge } from "@/components/ui/badge";
import { cardVariants } from "@/components/ui/card";
import { auJourPres, ilYa } from "@/lib/date-relative";
import type { BlocSatisfaction, RelanceLue, StagiaireSession } from "@/lib/qualiopi/sessions";
import { evaluationsDe } from "@/lib/qualiopi/sessions";
import { JOURS_SANS_ACTIVITE, type StagiaireARelancer } from "@/lib/qualiopi/suivi";
import { deNom, EMAIL, FINE, formaterNombre, INSECABLE, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { LIBELLES_QUESTIONNAIRE } from "@/lib/validations/qualiopi";

// Volets de la page d'une session rendus par le serveur : suivi (indicateur 12), évaluations des acquis (indicateurs 8
// et 11), satisfaction (indicateur 30) et documents (routes de components produites à la demande).

const CADRE = cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong");
const nombre1 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
const pct = (v: number | null) => (v === null ? "–" : `${nombre1.format(v)}${FINE}%`);
const ecart = (v: number | null) => (v === null ? "–" : Math.abs(v) < 0.05 ? "Stable" : `${v > 0 ? "+" : "−"}${nombre1.format(Math.abs(v))}${INSECABLE}pts`);
const note = (v: number | null) => (v === null ? "–" : `${nombre1.format(v)}${FINE}/${FINE}5`);

function TitreSection({ children, detail }: { children: string; detail?: string }) {
  return (
    <div className="grid gap-0.5">
      <h2 className="titre-carte text-ink">{children}</h2>
      {detail ? <p className="texte-meta text-ink-3">{detail}</p> : null}
    </div>
  );
}

// ---------- Suivi ----------

// Session terminée sans personne à relancer : seul l'historique reste (une preuve pour l'audit).
export function SectionSuivi({
  aRelancer,
  relances,
  maintenant,
  terminee,
}: {
  aRelancer: StagiaireARelancer[];
  relances: RelanceLue[];
  maintenant: Date;
  terminee: boolean;
}) {
  const sansActivite = !terminee || aRelancer.length > 0;
  return (
    <>
      {sansActivite ? (
        <>
          <TitreSection detail={`Stagiaires en formation sans activité depuis ${JOURS_SANS_ACTIVITE}${INSECABLE}jours`}>Sans activité</TitreSection>
          <div className={CADRE}>
            {aRelancer.length ? (
              <ul aria-label="Stagiaires sans activité">
                {aRelancer.map((s) => {
                  const recente = s.derniereRelance !== null && maintenant.getTime() - s.derniereRelance.getTime() < 86_400_000;
                  return (
                    <li
                      key={s.inscriptionId}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 border-t border-line px-ligne py-3.5 first:border-t-0 max-[480px]:grid-cols-1"
                    >
                      <div className="grid min-w-0 gap-0.5">
                        <Link href={`/admin/eleves/${s.userId}`} className="truncate text-sm font-semibold text-ink hover:text-accent-text">
                          {s.nom}
                        </Link>
                        <span className="texte-meta text-ink-3">
                          {s.derniereActivite
                            ? `Dernière activité ${ilYa(s.derniereActivite, maintenant, { precise: !auJourPres(s.derniereActivite) })}`
                            : "Aucune activité"}
                          {s.derniereRelance ? ` · relancé ${ilYa(s.derniereRelance, maintenant)}` : ""}
                          {s.adresseFictive ? " · adresse fictive, aucun envoi possible" : ""}
                        </span>
                      </div>
                      <BoutonRelancer
                        inscriptionId={s.inscriptionId}
                        nom={s.nom}
                        desactive={s.adresseFictive || recente}
                        raison={
                          s.adresseFictive
                            ? `Adresse fictive${FINE}: aucun ${EMAIL} ne peut partir`
                            : recente
                              ? "Déjà relancé ces dernières 24 heures"
                              : undefined
                        }
                      />
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EtatVide Icone={UserCheck} titre="Personne à relancer" className="py-8">
                Les stagiaires en cours sont actifs
              </EtatVide>
            )}
          </div>
        </>
      ) : null}

      {relances.length ? (
        <>
          <TitreSection detail="Preuves de suivi pour l’audit">Historique des relances</TitreSection>
          <ul className={CADRE} aria-label="Relances envoyées">
            {relances.map((r) => (
              <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-line px-ligne py-3 first:border-t-0">
                <span className="text-sm text-ink">
                  <span className="font-medium">{r.nom}</span>
                  <span className="text-ink-3"> · {EMAIL} de relance</span>
                </span>
                <span className="texte-meta text-ink-3">
                  <span className="donnee text-ink-2">
                    {jourAvecAnnee(r.createdAt)} à{INSECABLE}
                    {heure(r.createdAt)}
                  </span>
                  {r.par ? ` · par ${r.par}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="text-sm text-ink-3">Aucune relance envoyée pour l’instant</p>
      )}
    </>
  );
}

// ---------- Évaluations ----------

export function SectionEvaluations({ stagiaires }: { stagiaires: StagiaireSession[] }) {
  const { lignes, complets, moyenneEntree, moyenneSortie, moyenneEcart } = evaluationsDe(stagiaires);
  const remplies = lignes.filter((l) => l.entree !== null || l.sortie !== null).length;
  return (
    <>
      <dl aria-label="Moyennes de la session" className={cn(CADRE, "grid grid-cols-3 divide-x divide-line")}>
        {[
          { libelle: "Entrée", valeur: pct(moyenneEntree) },
          { libelle: "Sortie", valeur: pct(moyenneSortie) },
          { libelle: "Progression", valeur: ecart(moyenneEcart) },
        ].map((c) => (
          <div key={c.libelle} className="grid min-w-0 gap-0.5 px-ligne py-3">
            <dt className="texte-meta text-ink-3">{c.libelle}</dt>
            <dd className="titre-section tabular-nums text-ink">{c.valeur}</dd>
          </div>
        ))}
      </dl>
      {complets && complets < remplies ? (
        <p className="texte-meta text-ink-3">
          Moyennes sur {complets} {complets > 1 ? "stagiaires" : "stagiaire"}, entrée et sortie faites
        </p>
      ) : null}
      <div className={CADRE}>
        {stagiaires.length && remplies ? (
          <ul aria-label="Évaluations des acquis par stagiaire">
            <li
              className="hidden grid-cols-[minmax(0,1fr)_5rem_5rem_5rem] gap-x-4 border-b border-line px-ligne py-2.5 texte-meta font-medium text-ink-3 @min-[560px]:grid"
              aria-hidden="true"
            >
              <span>Stagiaire</span>
              <span className="text-right">Entrée</span>
              <span className="text-right">Sortie</span>
              <span className="text-right">Progression</span>
            </li>
            {lignes.map((l) => (
              <li
                key={l.inscriptionId}
                className="grid grid-cols-3 gap-x-4 gap-y-1 border-t border-line px-ligne py-3 first:border-t-0 @min-[560px]:grid-cols-[minmax(0,1fr)_5rem_5rem_5rem] [&:nth-child(2)]:border-t-0"
              >
                <span className="col-span-3 truncate text-sm font-medium text-ink @min-[560px]:col-span-1">{l.nom}</span>
                <span className="texte-meta text-ink-3 @min-[560px]:text-right">
                  <span className="block @min-[560px]:sr-only">Entrée </span>
                  <span className="tabular-nums text-ink-2">{pct(l.entree)}</span>
                </span>
                <span className="texte-meta text-ink-3 @min-[560px]:text-right">
                  <span className="block @min-[560px]:sr-only">Sortie </span>
                  <span className="tabular-nums text-ink-2">{pct(l.sortie)}</span>
                </span>
                <span className="texte-meta text-ink-3 @min-[560px]:text-right">
                  <span className="block @min-[560px]:sr-only">Progression </span>
                  <span
                    className={cn(
                      "tabular-nums",
                      l.ecart !== null && l.ecart > 0 ? "text-success-text" : l.ecart !== null && l.ecart < 0 ? "text-error" : "text-ink-2",
                    )}
                  >
                    {ecart(l.ecart)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <EtatVide Icone={ClipboardCheck} titre="Aucune évaluation remplie" className="py-8">
            Remplie à l’entrée puis à la sortie
          </EtatVide>
        )}
      </div>
    </>
  );
}

// ---------- Satisfaction ----------

export function SectionSatisfaction({ blocs }: { blocs: BlocSatisfaction[] }) {
  if (blocs.every((b) => !b.reponses)) {
    return (
      <div className={CADRE}>
        <EtatVide Icone={HeartPulse} titre="Aucune réponse pour l’instant" className="py-8">
          À chaud, puis à froid
        </EtatVide>
      </div>
    );
  }
  return (
    <>
      <dl aria-label="Notes moyennes" className={cn(CADRE, "grid grid-cols-2 divide-x divide-line")}>
        {blocs.map((b) => (
          <div key={b.type} className="grid min-w-0 content-start gap-0.5 px-ligne py-3">
            <dt className="texte-meta text-ink-3">{LIBELLES_QUESTIONNAIRE[b.type]}</dt>
            <dd className="grid gap-0.5">
              <span className="titre-section tabular-nums text-ink">{b.reponses ? note(b.moyenne) : "Aucune réponse"}</span>
              {b.reponses ? (
                <span className="texte-meta text-ink-3 tabular-nums">
                  {formaterNombre(b.reponses)} {b.reponses > 1 ? "réponses" : "réponse"}
                </span>
              ) : null}
            </dd>
          </div>
        ))}
      </dl>
      {blocs
        .filter((b) => b.reponses)
        .flatMap((b) =>
          b.questionnaires.map((q) => (
            // Le nombre de réponses d'une question n'est écrit que s'il diffère de celui du questionnaire (tuile)
            <section key={`${b.type}-${q.id}`} className="grid max-w-page-formulaire gap-3" aria-label={`${LIBELLES_QUESTIONNAIRE[b.type]}, ${q.titre}`}>
              <TitreSection detail={LIBELLES_QUESTIONNAIRE[b.type]}>{typographie(q.titre)}</TitreSection>
              <ul className={CADRE}>
                {q.questions.map((question) => (
                  <li key={question.id} className="grid gap-2 border-t border-line px-ligne py-2.5 first:border-t-0">
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4">
                      <span className="text-sm text-ink">{typographie(question.intitule)}</span>
                      {question.type === "echelle" ? (
                        <span className="texte-meta whitespace-nowrap text-ink-3">
                          <span className="tabular-nums text-ink">{note(question.moyenne)}</span>
                          {question.reponses !== b.reponses ? (
                            <>
                              {" · "}
                              <span className="donnee">{formaterNombre(question.reponses)}</span> {question.reponses > 1 ? "réponses" : "réponse"}
                            </>
                          ) : null}
                        </span>
                      ) : null}
                    </div>
                    {question.type === "choix" ? (
                      <ul className="flex flex-wrap gap-1.5">
                        {question.options.map((o) => (
                          <li key={o.libelle}>
                            <Badge variant="neutre">
                              {typographie(o.libelle)} <span className="font-mono tabular-nums">{formaterNombre(o.n)}</span>
                            </Badge>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {question.type === "texte" ? (
                      question.textes.length ? (
                        <Avis textes={question.textes} />
                      ) : (
                        <p className="texte-meta text-ink-3">Aucune réponse écrite</p>
                      )
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          )),
        )}
    </>
  );
}

const AVIS_MONTRES = 2;

// Réponses écrites : les deux premières, le reste replié
function Avis({ textes }: { textes: { texte: string; nom: string }[] }) {
  const reste = textes.slice(AVIS_MONTRES);
  const liste = (lus: typeof textes) => (
    <ul className="grid gap-2">
      {lus.map((t, i) => (
        <li key={i} className="grid gap-0.5 rounded-md bg-surface-2 px-3 py-2 text-sm text-ink-2">
          <span className="whitespace-pre-line">{typographie(t.texte)}</span>
          <span className="texte-meta text-ink-3">{t.nom}</span>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="grid gap-2">
      {liste(textes.slice(0, AVIS_MONTRES))}
      {reste.length ? (
        <details className="group/avis">
          <summary className="lien inline-flex min-h-9 cursor-pointer list-none items-center gap-1 text-sm group-open/avis:mb-2 [&::-webkit-details-marker]:hidden">
            {reste.length > 1 ? `Les ${reste.length} autres réponses` : "L’autre réponse"}
            <ChevronDown className="size-4 transition-transform duration-150 group-open/avis:rotate-180" strokeWidth={1.75} aria-hidden="true" />
          </summary>
          {liste(reste)}
        </details>
      ) : null}
    </div>
  );
}

// ---------- Documents ----------

const LIEN_DOCUMENT =
  "relative inline-flex cible-tactile items-center gap-1.5 rounded-md px-2 py-1 text-sm font-medium text-ink underline decoration-primary/35 decoration-[1.5px] underline-offset-[3px] transition-colors hover:bg-hover hover:decoration-primary";

// Les documents s'ouvrent dans un nouvel onglet, sans `download` : un succès part en téléchargement (en-tête
// `content-disposition: attachment`), un refus du serveur (409 : identité de l'organisme incomplète…) s'y lit en clair.
const NOUVEL_ONGLET = { target: "_blank", rel: "noopener noreferrer" } as const;

// Convention ou contrat envoyé à signer en ligne
const ETATS_SIGNATURE = {
  ENVOYEE: "À signer",
  SIGNEE_CLIENT: "À contresigner",
  COMPLETE: "Signée",
  ANNULEE: "Annulée",
} as const;

type StagiaireDocuments = {
  id: string;
  nom: string;
  modele: "convention" | "contrat" | null;
  signature: keyof typeof ETATS_SIGNATURE | null;
  tarifCentimes: number | null;
  entreprise: string | null;
  financement: string;
  statut: StagiaireSession["statut"];
};

// Colonnes du tableau par stagiaire, toujours les mêmes : un document qui ne s'applique pas laisse sa mention à sa place.
const COLONNES = [
  { chemin: "convention", libelle: "Convention" },
  { chemin: "convocation", libelle: "Convocation" },
  { chemin: "certificat", libelle: "Certificat" },
  { chemin: "attestation", libelle: "Attestation" },
  { chemin: "releve", libelle: "Relevé" },
] as const;
const GRILLE_DOCUMENTS = "@min-[760px]:grid-cols-[minmax(0,1fr)_repeat(5,6.5rem)]";

export function SectionDocuments({ sessionId, stagiaires }: { sessionId: string; stagiaires: StagiaireDocuments[] }) {
  return (
    <>
      <TitreSection detail="Produits à la demande, à jour des données">Session</TitreSection>
      <ul className={CADRE}>
        {[
          { href: `/api/qualiopi/sessions/${sessionId}/emargement`, libelle: "Feuille d’émargement", format: "PDF", Icone: FileText },
          { href: `/api/qualiopi/sessions/${sessionId}/dossier`, libelle: "Dossier d’audit", format: "ZIP", Icone: FileArchive },
        ].map((d) => (
          <li key={d.href} className="flex items-center justify-between gap-4 border-t border-line px-ligne py-3 first:border-t-0">
            <span className="inline-flex items-center gap-2.5 text-sm text-ink">
              <d.Icone className="size-4 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
              {d.libelle}
              <Badge variant="neutre">{d.format}</Badge>
            </span>
            <a href={d.href} className={LIEN_DOCUMENT} {...NOUVEL_ONGLET} aria-label={`Télécharger${FINE}: ${d.libelle} (nouvel onglet)`}>
              <Download className="size-4" strokeWidth={1.75} aria-hidden="true" />
              <span className="max-[359px]:hidden">Télécharger</span>
            </a>
          </li>
        ))}
      </ul>

      <TitreSection>Par stagiaire</TitreSection>
      <section className={CADRE} aria-label="Documents par stagiaire">
        {stagiaires.length ? (
          <ul className="@min-[760px]:hidden" aria-label="Documents à télécharger">
            {stagiaires.map((s) => (
              <li key={s.id} className="border-t border-line first:border-t-0">
                <details className="group/stagiaire">
                  <summary className="anneau-dedans flex min-h-12 cursor-pointer list-none items-center gap-3 px-ligne [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{s.nom}</span>
                    <EtatDocuments stagiaire={s} />
                    <ChevronDown
                      className="size-4 flex-none text-ink-3 transition-transform duration-150 group-open/stagiaire:rotate-180"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </summary>
                  <ul className="border-t border-line bg-surface-2 py-1">
                    {COLONNES.map((c) => (
                      <LigneDocument key={c.chemin} stagiaire={s} chemin={c.chemin} libelle={c.libelle} />
                    ))}
                  </ul>
                </details>
              </li>
            ))}
          </ul>
        ) : (
          <EtatVide Icone={BarChart3} titre="Aucun stagiaire inscrit" className="py-8">
            {null}
          </EtatVide>
        )}
        {stagiaires.length ? (
          <div role="table" aria-label="Documents à télécharger" className="hidden @min-[760px]:block">
            <div role="rowgroup" className="border-b border-line bg-surface-2">
              <div role="row" className={cn("grid items-center gap-x-2 px-ligne py-2", GRILLE_DOCUMENTS)}>
                <span role="columnheader" className="surtitre">
                  Stagiaire
                </span>
                {COLONNES.map((c) => (
                  <span key={c.chemin} role="columnheader" className="surtitre text-center">
                    {c.libelle}
                  </span>
                ))}
              </div>
            </div>
            <div role="rowgroup">
              {stagiaires.map((s) => (
                <div key={s.id} role="row" className={cn("grid items-center gap-x-2 border-t border-line px-ligne py-2.5 first:border-t-0", GRILLE_DOCUMENTS)}>
                  <span role="rowheader" className="min-w-0 truncate text-sm font-medium text-ink">
                    {s.nom}
                  </span>
                  {COLONNES.map((c) => (
                    <CelluleDocument key={c.chemin} stagiaire={s} chemin={c.chemin} libelle={c.libelle} />
                  ))}
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </section>
    </>
  );
}

// Ce que devient le document d'un stagiaire : son nom, l'état de sa signature en ligne, et s'il ne se produit pas (CPF,
// tarif à renseigner, formation pas encore terminée), la raison, en toutes lettres et en deux mots pour le tableau.
function lireDocument(s: StagiaireDocuments, chemin: string, libelle: string) {
  const convention = chemin === "convention";
  const signature = convention && s.signature ? (s.signature === "COMPLETE" && s.modele === "contrat" ? "Signé" : ETATS_SIGNATURE[s.signature]) : null;
  const etat = convention && !signature ? etatConvention(s) : null;
  const nom = convention && s.modele === "contrat" ? "Contrat" : libelle;
  if (etat && !etat.lien) return { nom, signature, empeche: s.modele ? etat.mention : "Pas de convention (CPF)", court: s.modele ? "À compléter" : "CPF" };
  // Un document de fin de formation ne s'édite pas avant la fin : daté d'aujourd'hui, il attesterait de ce qui n'a pas eu lieu
  if ((chemin === "attestation" || chemin === "certificat") && s.statut !== "TERMINEE" && s.statut !== "ABANDON")
    return { nom, signature, empeche: `${libelle}${FINE}: à la fin de la formation`, court: "À la fin" };
  if (chemin === "attestation" && s.statut === "ABANDON")
    return { nom, signature, empeche: `Pas d’attestation${FINE}: formation interrompue`, court: "Aucune" };
  return { nom, signature, empeche: null, court: null };
}

// « À contresigner » attend l'organisme : seul état mis en avant
function MentionSignature({ texte, aFaire }: { texte: string; aFaire: boolean }) {
  return aFaire ? (
    <Etat ton="attention" className="flex-none">
      {texte}
    </Etat>
  ) : (
    <span className="texte-meta flex-none text-ink-3">{texte}</span>
  );
}

// Sur la ligne repliée d'un stagiaire : où en est sa convention
function EtatDocuments({ stagiaire: s }: { stagiaire: StagiaireDocuments }) {
  const { signature, empeche } = lireDocument(s, "convention", "Convention");
  const texte = signature ?? (empeche ? (s.modele ? "À compléter" : null) : s.modele === "contrat" ? "Non envoyé" : "Non envoyée");
  return texte ? <MentionSignature texte={texte} aFaire={s.signature === "SIGNEE_CLIENT"} /> : null;
}

function LigneDocument({ stagiaire: s, chemin, libelle }: { stagiaire: StagiaireDocuments; chemin: string; libelle: string }) {
  const { nom, signature, empeche } = lireDocument(s, chemin, libelle);
  if (empeche) return <li className="texte-meta flex min-h-11 items-center px-ligne text-ink-3">{empeche}</li>;
  return (
    <li>
      <a
        href={`/api/qualiopi/inscriptions/${s.id}/${chemin}`}
        {...NOUVEL_ONGLET}
        className="anneau-dedans flex min-h-11 items-center gap-2.5 px-ligne text-sm text-ink hover:bg-hover"
        aria-label={`${nom} ${deNom(s.nom)}${signature ? `, ${signature.toLowerCase()}` : ""} (nouvel onglet)`}
      >
        <Download className="size-4 flex-none text-ink-3" strokeWidth={1.75} aria-hidden="true" />
        <span className="flex-1">{nom}</span>
        {signature ? <MentionSignature texte={signature} aFaire={s.signature === "SIGNEE_CLIENT"} /> : null}
      </a>
    </li>
  );
}

// Une cellule du tableau : une icône sous l'en-tête de sa colonne, ou la raison à la place du lien
function CelluleDocument({ stagiaire: s, chemin, libelle }: { stagiaire: StagiaireDocuments; chemin: string; libelle: string }) {
  const { nom, signature, empeche, court } = lireDocument(s, chemin, libelle);
  if (empeche)
    return (
      <span role="cell" className="texte-meta text-center text-ink-3" title={empeche}>
        <span aria-hidden="true">{court}</span>
        <span className="sr-only">{empeche}</span>
      </span>
    );
  return (
    <span role="cell" className="flex flex-col items-center justify-center">
      <a
        href={`/api/qualiopi/inscriptions/${s.id}/${chemin}`}
        {...NOUVEL_ONGLET}
        className={cn(LIEN_DOCUMENT, "size-9 justify-center px-0 no-underline")}
        aria-label={`${nom} ${deNom(s.nom)} (nouvel onglet)`}
        title={`${nom} ${deNom(s.nom)}`}
      >
        <Download className="size-4 flex-none" strokeWidth={1.75} aria-hidden="true" />
      </a>
      {signature ? <MentionSignature texte={signature} aFaire={s.signature === "SIGNEE_CLIENT"} /> : null}
    </span>
  );
}
