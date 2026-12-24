import { ArrowLeft, ChevronDown, Download, Video } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { buttonVariants } from "@/components/admin/controles";
import { EntetePage } from "@/components/admin/entete-page";
import { jourSemaine, plageHoraire } from "@/components/admin/qualiopi/sessions/format";
import { durees } from "@/components/jury/format-jury";
import { GrilleNotation } from "@/components/jury/grille-notation";
import { SquelettePassage } from "@/components/jury/squelettes";
import type { NoteClient } from "@/components/jury/use-note-optimiste";
import { prisma } from "@/lib/db";
import { partiesParis } from "@/lib/heure-paris";
import { passagePourJure } from "@/lib/qualiopi/jury/acces";
import { baremeInstantane } from "@/lib/qualiopi/jury/instantane";
import { passagePourNotation, type PassageNotation } from "@/lib/qualiopi/jury/mes-passages";
import { exigerJure, utilisateurReel } from "@/lib/session";
import { typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";

export async function generateMetadata({ params }: PageProps<"/jury/passages/[id]">): Promise<Metadata> {
  const [{ id }, utilisateur] = await Promise.all([params, utilisateurReel()]);
  if (!utilisateur || !(await passagePourJure(utilisateur, id))) return { title: "Passage" };
  const p = await prisma.passageEpreuve.findUnique({ where: { id }, select: { inscription: { select: { user: { select: { name: true } } } } } });
  return { title: p ? `${p.inscription.user.name} · Jury` : "Passage" };
}

// Un passage vu par l'un de ses jurés : en-tête (nom du candidat, jamais son adresse, son financement ni ses besoins
// d'adaptation ; épreuve, session, horaire, lieu ou visio, durées), puis la grille à noter et à signer. Un passage d'un
// autre juré, ou qui n'existe plus : introuvable (not-found.tsx).
export default function PagePassageJury({ params }: PageProps<"/jury/passages/[id]">) {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-5 px-4 py-contenu sm:px-5">
      <Link href="/jury" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ml-3 w-fit")}>
        <ArrowLeft data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
        Mes passages
      </Link>
      <Suspense fallback={<SquelettePassage />}>
        <Passage params={params} />
      </Suspense>
    </main>
  );
}

async function Passage({ params }: Pick<PageProps<"/jury/passages/[id]">, "params">) {
  const utilisateur = await exigerJure();
  await connection();
  const { id } = await params;
  if (!(await passagePourJure(utilisateur, id))) notFound();
  const maintenant = new Date();
  const p = await passagePourNotation(id, utilisateur.id, maintenant);
  if (!p) notFound();

  const notes: Record<string, NoteClient> = Object.fromEntries(
    Object.entries(p.notes).map(([critereId, n]) => [
      critereId,
      {
        valeur: n.valeur,
        observation: n.observation ?? "",
        version: n.version,
        parNom: n.parNom,
        parMoi: n.parId === utilisateur.id,
        majLe: n.majLe.toISOString(),
      },
    ]),
  );
  // La grille se remonte quand son statut, son gel ou ses signatures changent (après « Signer », l'absence, un rechargement)
  const cle = `${p.statut}:${p.figeLe?.toISOString() ?? ""}:${p.jures.filter((j) => j.signeLe).length}`;

  return (
    <>
      {/* Sans `download` : le serveur répond en pièce jointe, et une erreur s'affiche en clair */}
      <EntetePage
        titre={p.candidat}
        action={
          <a href={`/api/qualiopi/passages/${p.id}/grille`} className={buttonVariants({ variant: "outline" })}>
            <Download strokeWidth={1.75} aria-hidden="true" />
            Grille en PDF
          </a>
        }
      />
      <EnTetePassage p={p} />
      <GrilleNotation
        key={cle}
        passageId={p.id}
        candidat={p.candidat}
        moi={{ id: utilisateur.id, nom: utilisateur.nom }}
        aujourdhui={partiesParis(maintenant).jour}
        miseEnSituation={p.grille.description}
        competences={p.grille.competences}
        bareme={baremeInstantane(p.grille)}
        notes={notes}
        autoEvaluation={p.autoEvaluation}
        synthese={{ texte: p.synthese.texte ?? "", version: p.synthese.version }}
        statut={p.statut}
        figeLe={p.figeLe?.toISOString() ?? null}
        jures={p.jures.map((j) => ({ userId: j.userId, nom: j.nom, signeLe: j.signeLe?.toISOString() ?? null }))}
      />
    </>
  );
}

// Sous le titre : ce qui sert le jour même (horaire, lieu ou visio, durées), le bouton de la visio, puis le reste au clic
function EnTetePassage({ p }: { p: PassageNotation }) {
  const bloc = [p.grille.bloc.code, p.grille.bloc.intitule].filter(Boolean).join(" · ");
  const visio = p.epreuve.modalite === "VISIO";
  const details = [
    ["Certification", p.certification],
    ["Bloc", bloc],
    ["Session", p.session.nom],
  ].filter((d): d is [string, string] => Boolean(d[1]));
  return (
    <div className="-mt-2 grid gap-3">
      <div className="grid gap-0.5 text-sm">
        <p className="text-pretty text-ink">{typographie(p.epreuve.intitule)}</p>
        <p className="texte-meta text-pretty text-ink-3">
          {[
            p.debut ? `${jourSemaine(p.debut)}${p.fin ? `, ${plageHoraire(p.debut, p.fin)}` : ""}` : "Date à venir",
            visio ? (p.epreuve.lienVisio ? null : "En visio, lien à venir") : p.epreuve.lieu ? typographie(p.epreuve.lieu) : null,
            durees(p.epreuve.dureePresentationMin, p.epreuve.dureeQuestionsMin),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <div className="flex flex-wrap items-start gap-x-4 gap-y-1">
        {visio && p.epreuve.lienVisio && !p.figeLe ? (
          <a href={p.epreuve.lienVisio} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline" })}>
            <Video strokeWidth={1.75} aria-hidden="true" />
            Rejoindre la visio
          </a>
        ) : null}
        <details className="group/details texte-meta min-w-0 flex-[1_1_12rem]">
          <summary className="anneau-dedans relative cible-tactile flex min-h-9 w-fit cursor-pointer list-none items-center gap-1.5 rounded-md text-ink-2 hover:text-ink [&::-webkit-details-marker]:hidden">
            Certification et session
            <ChevronDown className="size-4 text-ink-3 transition-transform duration-150 group-open/details:rotate-180" strokeWidth={1.75} aria-hidden="true" />
          </summary>
          <dl className="grid gap-1 pb-1">
            {details.map(([nom, valeur]) => (
              <div key={nom} className="flex min-w-0 gap-1.5">
                <dt className="text-ink-3">{nom}</dt>
                <dd className="min-w-0 text-ink-2">{typographie(valeur)}</dd>
              </div>
            ))}
          </dl>
        </details>
      </div>
    </div>
  );
}
