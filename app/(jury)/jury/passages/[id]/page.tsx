import { ArrowLeft, Download } from "lucide-react";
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

function hote(lien: string) {
  try {
    return new URL(lien).host;
  } catch {
    return lien;
  }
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

// Détails sous le titre
function EnTetePassage({ p }: { p: PassageNotation }) {
  const bloc = [p.grille.bloc.code, p.grille.bloc.intitule].filter(Boolean).join(" · ");
  return (
    <dl className="texte-meta -mt-2 flex flex-wrap gap-x-5 gap-y-1 text-ink-3">
      <div className="flex min-w-0 gap-1.5">
        <dt>Épreuve</dt>
        <dd className="min-w-0 text-ink-2">{typographie(p.epreuve.intitule)}</dd>
      </div>
      <div className="flex min-w-0 gap-1.5">
        <dt>Certification</dt>
        <dd className="min-w-0 text-ink-2">{typographie(p.certification)}</dd>
      </div>
      {bloc ? (
        <div className="flex min-w-0 gap-1.5">
          <dt>Bloc</dt>
          <dd className="min-w-0 text-ink-2">{typographie(bloc)}</dd>
        </div>
      ) : null}
      <div className="flex min-w-0 gap-1.5">
        <dt>Session</dt>
        <dd className="min-w-0 text-ink-2">{typographie(p.session.nom)}</dd>
      </div>
      <div className="flex gap-1.5">
        <dt>Horaire</dt>
        <dd className="text-ink-2">
          {p.debut ? (
            <span className="donnee">
              {jourSemaine(p.debut)}
              {p.fin ? `, ${plageHoraire(p.debut, p.fin)}` : ""}
            </span>
          ) : (
            "Date à venir"
          )}
        </dd>
      </div>
      {p.epreuve.modalite === "VISIO" ? (
        <div className="flex min-w-0 gap-1.5">
          <dt>Visio</dt>
          <dd className="min-w-0 truncate pointer-coarse:-my-3.5 pointer-coarse:py-3.5">
            {p.epreuve.lienVisio ? (
              <a href={p.epreuve.lienVisio} target="_blank" rel="noopener noreferrer" className="relative cible-tactile text-accent-text hover:underline">
                {hote(p.epreuve.lienVisio)}
              </a>
            ) : (
              <span className="text-ink-2">Lien à venir</span>
            )}
          </dd>
        </div>
      ) : p.epreuve.lieu ? (
        <div className="flex min-w-0 gap-1.5">
          <dt>Lieu</dt>
          <dd className="min-w-0 text-ink-2">{typographie(p.epreuve.lieu)}</dd>
        </div>
      ) : null}
      <div className="flex gap-1.5">
        <dt>Durées</dt>
        <dd className="text-ink-2">{durees(p.epreuve.dureePresentationMin, p.epreuve.dureeQuestionsMin)}</dd>
      </div>
    </dl>
  );
}
