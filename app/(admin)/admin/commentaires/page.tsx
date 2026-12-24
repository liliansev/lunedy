import { ArrowRight, MessageSquare } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Fragment, Suspense } from "react";
import { EntetePage } from "@/components/admin/entete-page";
import { Pagination } from "@/components/admin/pagination";
import { ControleSegmente } from "@/components/controle-segmente";
import { EtatVide } from "@/components/etat-vide";
import { VignettesCaptures } from "@/components/lecon/commentaires/vignettes-captures";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { boiteCommentaires, COMMENTAIRES_PAR_PAGE, compteursCommentaires, FILTRES_COMMENTAIRES, type FiltreCommentaires } from "@/lib/commentaires";
import { prisma } from "@/lib/db";
import { formaterDuree } from "@/lib/duree";
import { initiales, teinteAvatar } from "@/lib/initiales";
import { exigerAdmin } from "@/lib/session";
import { formaterNombre, typographie } from "@/lib/typographie";
import { motifMentions } from "@/lib/validations/commentaires";

export const metadata: Metadata = { title: "Questions" };

const LIBELLE: Record<FiltreCommentaires, string> = { "a-repondre": "À répondre", tous: "Toutes les questions" };

// Date complète en infobulle de la date relative (« il y a 3 jours » : une seule écriture dans « À traiter »).
const DATE_COMPLETE = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export default function PageCommentaires({ searchParams }: PageProps<"/admin/commentaires">) {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-5 px-4 py-contenu sm:px-5">
      <Suspense fallback={<Squelette />}>
        <Boite searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

// Texte d'une question : retours à la ligne gardés, espaces fines, mentions connues en encre 600 (jaune en sombre),
// comme sous la leçon.
function TexteQuestion({ texte, motif }: { texte: string; motif: string | null }) {
  if (!motif) return <>{typographie(texte)}</>;
  const morceaux = texte.split(new RegExp(`(${motif})`, "gu"));
  return (
    <>
      {morceaux.map((m, i) =>
        i % 2 === 0 ? (
          <Fragment key={i}>{typographie(m)}</Fragment>
        ) : (
          <span key={i} className="font-semibold text-accent-text">
            {m}
          </span>
        ),
      )}
    </>
  );
}

async function Boite({ searchParams }: Pick<PageProps<"/admin/commentaires">, "searchParams">) {
  await exigerAdmin();
  const parametres = await searchParams;
  const filtre: FiltreCommentaires = premierFiltre(parametres.filtre);
  const [compteurs, equipe] = await Promise.all([compteursCommentaires(), prisma.user.findMany({ where: { role: "ADMIN" }, select: { name: true } })]);
  // Pages de 50 questions, comme la liste des élèves (E-64) ; une page au-delà de la dernière ramène à la dernière.
  const pages = Math.max(1, Math.ceil(compteurs[filtre] / COMMENTAIRES_PAR_PAGE));
  const page = Math.min(premierePage(parametres.page), pages);
  const questions = await boiteCommentaires(filtre, page);
  // Mentions reconnues : l'équipe et les auteurs des questions affichées (les mentions de la leçon en sont un sous-ensemble).
  const motif = motifMentions([...equipe.map((u) => u.name), ...questions.map((q) => q.auteur.nom)]);

  return (
    <>
      {/* Les compteurs vivent dans les filtres, sous l'en-tête (« À répondre 3 », « Toutes les questions 12 ») : pas de
          total qui les répète à côté du titre. */}
      <EntetePage
        dansOnglet
        titre="Questions"
        filtres={
          <ControleSegmente
            etiquette="Filtrer les questions"
            actif={filtre}
            elements={FILTRES_COMMENTAIRES.map((f) => ({
              valeur: f,
              libelle: LIBELLE[f],
              compteur: formaterNombre(compteurs[f]),
              href: adresseBoite(f, 1),
            }))}
          />
        }
      />

      {questions.length ? (
        <>
          <Card variant="cadre" className="gap-0 py-0 dark:border-line-strong">
            <ol aria-label={LIBELLE[filtre]}>
              {questions.map((q) => (
                <li
                  key={q.id}
                  className="relative grid grid-cols-[28px_minmax(0,1fr)] gap-3 border-t border-line px-ligne py-4 transition-colors first:border-t-0 hover:bg-hover"
                >
                  <Avatar size="sm" aria-hidden="true">
                    <AvatarFallback className={teinteAvatar(q.auteur.nom)}>{initiales(q.auteur.nom)}</AvatarFallback>
                  </Avatar>
                  <div className="grid min-w-0 gap-1.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                      {/* Le nom mène à la fiche de l'élève, au-dessus du lien qui couvre la ligne ; un ancien élève n'en a plus */}
                      {q.auteur.id ? (
                        <Link
                          href={`/admin/eleves/${q.auteur.id}`}
                          className="relative z-10 cible-tactile text-sm font-medium transition-colors hover:text-accent-text"
                        >
                          {q.auteur.nom}
                        </Link>
                      ) : (
                        <span className="text-sm font-medium text-ink-2">{q.auteur.nom}</span>
                      )}
                      <time dateTime={q.date} title={DATE_COMPLETE.format(new Date(q.date))} className="texte-meta text-ink-3">
                        {q.quand}
                      </time>
                    </div>
                    {/* Le moment de la vidéo suit le nom de la leçon dans le texte (jamais seul sur sa ligne), et seulement
                        au-delà de la première seconde. */}
                    <p className="texte-meta text-ink-2">
                      {q.formation} › {q.lecon}
                      {q.secondes ? (
                        <>
                          {" "}
                          <Badge variant="timecode" className="ml-1 align-middle">
                            <span className="sr-only">au moment </span>
                            {formaterDuree(q.secondes)}
                          </Badge>
                        </>
                      ) : null}
                    </p>
                    <p className="line-clamp-3 max-w-texte text-[0.9375rem] leading-relaxed [overflow-wrap:anywhere] whitespace-pre-line">
                      <TexteQuestion texte={q.texte} motif={motif} />
                    </p>
                    {/* Au-dessus du lien qui couvre la ligne : chaque vignette ouvre sa capture en grand */}
                    {q.images.length ? <VignettesCaptures images={q.images} auteur={q.auteur.nom} className="relative z-10 w-fit py-0.5" /> : null}
                    <div className="texte-meta flex flex-wrap items-center gap-x-3 gap-y-1">
                      {/* Toute la ligne mène à la question, ouverte dans la leçon où l'on répond */}
                      <Link
                        href={q.lien}
                        className="inline-flex items-center gap-1 font-medium text-ink-2 transition-colors after:absolute after:inset-0 hover:text-ink [&_svg]:transition-transform [&_svg]:duration-200 hover:[&_svg]:translate-x-[3px]"
                      >
                        {filtre === "a-repondre" || !q.derniereReponse?.equipe ? "Répondre dans la leçon" : "Voir dans la leçon"}
                        <span className="sr-only">
                          {" "}
                          à {q.auteur.nom}, {q.lecon}
                        </span>
                        <ArrowRight className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                      </Link>
                      {q.reponses ? (
                        <span className="text-ink-3">
                          <span className="donnee text-xs">{q.reponses}</span> réponse{q.reponses > 1 ? "s" : ""}, la dernière de {q.derniereReponse?.nom}{" "}
                          {q.derniereReponse?.quand}
                        </span>
                      ) : (
                        <span className="text-ink-3">Pas encore de réponse</span>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
          <Pagination
            total={compteurs[filtre]}
            debut={(page - 1) * COMMENTAIRES_PAR_PAGE + 1}
            affiches={questions.length}
            page={page}
            pages={pages}
            precedente={page > 1 ? adresseBoite(filtre, page - 1) : null}
            suivante={page < pages ? adresseBoite(filtre, page + 1) : null}
          />
        </>
      ) : (
        // Même conteneur que la liste (cadre de 18 px) : la page ne change pas de forme quand elle se vide.
        <Card variant="cadre" className="dark:border-line-strong">
          {/* Pas de bouton vers « Toutes les questions » : le segment juste au-dessus y mène déjà. */}
          {filtre === "a-repondre" && compteurs.tous ? (
            <EtatVide Icone={MessageSquare} titre="Rien à répondre">
              Chaque question a sa réponse
            </EtatVide>
          ) : (
            <EtatVide Icone={MessageSquare} titre="Aucune question pour l’instant">
              Les questions arriveront ici
            </EtatVide>
          )}
        </Card>
      )}
    </>
  );
}

function premierFiltre(valeur: string | string[] | undefined): FiltreCommentaires {
  return (Array.isArray(valeur) ? valeur[0] : valeur) === "tous" ? "tous" : "a-repondre";
}

// Numéro de page lu dans l'adresse : un entier positif, sinon la première.
function premierePage(valeur: string | string[] | undefined) {
  const n = Number(Array.isArray(valeur) ? valeur[0] : valeur);
  return Number.isInteger(n) && n > 1 ? n : 1;
}

function adresseBoite(filtre: FiltreCommentaires, page: number) {
  const parametres = new URLSearchParams();
  if (filtre === "tous") parametres.set("filtre", "tous");
  if (page > 1) parametres.set("page", String(page));
  const suite = parametres.toString();
  return suite ? `/admin/commentaires?${suite}` : "/admin/commentaires";
}

// Aux formes de la boîte : carte cadre (18 px, filet seul) comme la liste des questions.
function Squelette() {
  return (
    <>
      <p className="sr-only" role="status">
        Chargement des questions…
      </p>
      <div className="grid gap-5" aria-busy="true">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="-mb-1.5 h-[38px] w-80 max-w-full rounded-controle" />
      </div>
      <Card variant="cadre" className="gap-0 py-0 dark:border-line-strong" aria-busy="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="grid grid-cols-[28px_minmax(0,1fr)] gap-3 border-t border-line px-ligne py-4 first:border-t-0">
            <Skeleton className="size-7 rounded-full" />
            <div className="grid gap-2">
              <Skeleton className="h-4 w-56" />
              <Skeleton className="h-3 w-72" />
              <Skeleton className="h-4 w-full max-w-xl" />
            </div>
          </div>
        ))}
      </Card>
    </>
  );
}
