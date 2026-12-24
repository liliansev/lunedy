import { Bookmark, MessageCircleQuestion, NotebookPen, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { EntetePageEleve } from "@/components/eleve/entete-page-eleve";
import { Etat } from "@/components/etat";
import { EtatVide } from "@/components/etat-vide";
import { cardVariants } from "@/components/ui/card";
import { type GroupeNotes, notesDuCarnet, type QuestionCarnet, questionsDuCarnet } from "@/lib/carnet";
import { ilYa } from "@/lib/date-relative";
import { exigerUtilisateur } from "@/lib/session";
import { moment } from "@/lib/temps";
import { guillemets } from "@/lib/typographie";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Mes notes" };

// « Mes notes » de l'élève : ce qu'il a laissé dans les leçons, réuni en une page (lib/carnet.ts). Trois onglets en
// liens (?onglet=), sans compte affiché : Notes (texte et moment de la vidéo), Marque-pages (repères du lecteur, sans
// texte), Questions (posées sous les leçons, avec la réponse de l'équipe ou non). Un moment mène à la vidéo à cet
// instant (?t=), une question à son fil (#commentaire-…).

type Onglet = "notes" | "reperes" | "questions";
const ONGLETS: { cle: Onglet; libelle: string }[] = [
  { cle: "notes", libelle: "Notes" },
  { cle: "reperes", libelle: "Marque-pages" },
  { cle: "questions", libelle: "Questions" },
];

export default async function PageCarnet({ searchParams }: PageProps<"/carnet">) {
  const utilisateur = await exigerUtilisateur();
  await connection();
  const demande = (await searchParams).onglet;
  const onglet: Onglet = ONGLETS.find((o) => o.cle === demande)?.cle ?? "notes";
  const [{ notes, reperes }, questions] = await Promise.all([notesDuCarnet(utilisateur.id), questionsDuCarnet(utilisateur.id)]);
  const maintenant = new Date();
  const comptes: Record<Onglet, number> = {
    notes: notes.reduce((n, g) => n + g.notes.length, 0),
    reperes: reperes.reduce((n, g) => n + g.notes.length, 0),
    questions: questions.length,
  };

  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-carte px-page py-page">
      <EntetePageEleve titre="Mes notes" chapo="Vos notes, repères et questions des leçons" />
      <div className="grid gap-4">
        {/* Onglets en liens : le texte du premier s'aligne sur le titre ; la rangée défile seule au téléphone */}
        <nav aria-label="Sections de mes notes" className="border-b border-line">
          <ul className="-mx-2.5 flex gap-1 overflow-x-auto [scrollbar-width:none] sm:gap-2 [&::-webkit-scrollbar]:hidden">
            {ONGLETS.map((o) => (
              <li key={o.cle} className="flex">
                <Link
                  href={o.cle === "notes" ? "/carnet" : `/carnet?onglet=${o.cle}`}
                  scroll={false}
                  aria-current={onglet === o.cle ? "page" : undefined}
                  className="anneau-dedans group/onglet relative inline-flex h-[46px] items-center gap-1.5 px-2.5 text-[0.9375rem] whitespace-nowrap text-ink-3 transition-colors duration-150 ease-fil hover:text-ink focus-clavier:rounded-md aria-[current=page]:font-semibold aria-[current=page]:text-ink after:pointer-events-none after:absolute after:inset-x-2.5 after:bottom-0 after:h-0.5 after:rounded-full aria-[current=page]:after:bg-cta"
                >
                  <span className="grid *:col-start-1 *:row-start-1">
                    <span aria-hidden="true" className="invisible font-semibold">
                      {o.libelle}
                    </span>
                    <span>{o.libelle}</span>
                  </span>
                  {/* Pas de chiffre à côté du libellé (2026-12-10, « Pas de chiffres à côté des titres ») : lecteurs d'écran seulement */}
                  {comptes[o.cle] ? <span className="sr-only"> ({comptes[o.cle]})</span> : null}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        {onglet === "notes" ? (
          notes.length ? (
            <ListeNotes groupes={notes} maintenant={maintenant} />
          ) : (
            <Vide Icone={NotebookPen} titre="Aucune note pour l’instant">
              Ajoutez-en sous une vidéo
            </Vide>
          )
        ) : onglet === "reperes" ? (
          reperes.length ? (
            <ListeReperes groupes={reperes} />
          ) : (
            <Vide Icone={Bookmark} titre="Aucun marque-page">
              Posez-en depuis le lecteur vidéo
            </Vide>
          )
        ) : questions.length ? (
          <ListeQuestions questions={questions} maintenant={maintenant} />
        ) : (
          <Vide Icone={MessageCircleQuestion} titre="Aucune question posée">
            Posez-en sous une leçon
          </Vide>
        )}
      </div>
    </main>
  );
}

function Vide({ Icone, titre, children }: { Icone: LucideIcon; titre: string; children: string }) {
  return (
    <div className={cardVariants()}>
      <EtatVide Icone={Icone} titre={titre}>
        {children}
      </EtatVide>
    </div>
  );
}

// En-tête d'un groupe : la leçon (lien) et sa formation
function EnteteLecon({ groupe }: { groupe: GroupeNotes }) {
  return (
    <div className="grid gap-0.5 px-5 pt-4 pb-3">
      <Link href={groupe.lecon.href} className="relative cible-tactile w-fit font-semibold text-pretty text-ink underline-offset-2 hover:underline">
        {groupe.lecon.titre}
      </Link>
      <p className="texte-meta truncate text-ink-3">{groupe.lecon.formation}</p>
    </div>
  );
}

// Moment de la vidéo, en mono : mène à la vidéo à cet instant
function Moment({ href, secondes, titre }: { href: string; secondes: number; titre: string }) {
  return (
    <Link
      href={href}
      className="donnee relative cible-tactile inline-flex h-7 items-center rounded-md border border-line bg-surface-2 px-2 text-[0.8125rem] text-ink-2 transition-colors hover:border-line-strong hover:text-ink"
    >
      {moment(secondes)}
      <span className="sr-only">{`, revoir ${guillemets(titre)} à ce moment`}</span>
    </Link>
  );
}

function ListeNotes({ groupes, maintenant }: { groupes: GroupeNotes[]; maintenant: Date }) {
  return (
    <ul className="grid gap-4">
      {groupes.map((groupe) => (
        <li key={groupe.lecon.id} className={cn(cardVariants(), "grid overflow-hidden")}>
          <EnteteLecon groupe={groupe} />
          <ul className="grid divide-y divide-line border-t border-line">
            {groupe.notes.map((note) => (
              <li key={note.id} className="grid grid-cols-[4.25rem_minmax(0,1fr)] items-start gap-3 px-5 py-3">
                {note.secondes !== null ? (
                  <span className="justify-self-start">
                    <Moment href={note.href} secondes={note.secondes} titre={groupe.lecon.titre} />
                  </span>
                ) : (
                  <span />
                )}
                <div className="grid gap-1 pt-0.5">
                  <p className="text-pretty break-words whitespace-pre-line text-ink">{note.texte}</p>
                  <p className="texte-meta text-ink-3">{ilYa(note.le, maintenant, { majuscule: true })}</p>
                </div>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}

// Marque-pages : une ligne par leçon, ses repères à la suite, dans l'ordre de la vidéo
function ListeReperes({ groupes }: { groupes: GroupeNotes[] }) {
  return (
    <ul className={cn(cardVariants(), "grid divide-y divide-line overflow-hidden")}>
      {groupes.map((groupe) => (
        <li key={groupe.lecon.id} className="grid gap-0">
          <EnteteLecon groupe={groupe} />
          <ul className="-mt-1 flex flex-wrap gap-2 px-5 pb-4" aria-label={`Marque-pages de ${guillemets(groupe.lecon.titre)}`}>
            {groupe.notes.map((note) =>
              note.secondes !== null ? (
                <li key={note.id}>
                  <Moment href={note.href} secondes={note.secondes} titre={groupe.lecon.titre} />
                </li>
              ) : null,
            )}
          </ul>
        </li>
      ))}
    </ul>
  );
}

// Questions : la ligne mène au fil sous la leçon ; à droite, la réponse de l'équipe ou l'attente
function ListeQuestions({ questions, maintenant }: { questions: QuestionCarnet[]; maintenant: Date }) {
  return (
    <ul className={cn(cardVariants(), "grid divide-y divide-line overflow-hidden")}>
      {questions.map((q) => (
        <li
          key={q.id}
          className="relative grid gap-x-4 gap-y-2 px-5 py-3.5 transition-colors duration-150 hover:bg-hover @min-[640px]:grid-cols-[minmax(0,1fr)_auto]"
        >
          <div className="grid min-w-0 gap-1">
            <Link
              href={q.href}
              className="anneau-dedans line-clamp-2 text-pretty break-words text-ink after:absolute after:inset-0 after:content-[''] focus-clavier:after:rounded-none"
            >
              {q.texte}
            </Link>
            <p className="texte-meta truncate text-ink-3">
              {q.lecon.titre} · {ilYa(q.le, maintenant)}
            </p>
          </div>
          <div className="flex items-center gap-3 @min-[640px]:justify-end">
            {q.repondue ? (
              <Etat ton="succes">Réponse de l’équipe</Etat>
            ) : q.reponses ? (
              <Etat ton="neutre">
                {q.reponses} {q.reponses > 1 ? "réponses" : "réponse"}
              </Etat>
            ) : (
              <Etat ton="creux">En attente de réponse</Etat>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
