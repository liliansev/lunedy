import { Archive, ArrowLeft, Lock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { EntetePage } from "@/components/admin/entete-page";
import { EditeurGrille } from "@/components/admin/qualiopi/jury/editeur-grille";
import { ActionsGrille } from "@/components/admin/qualiopi/jury/liste-grilles";
import { SqueletteGrille } from "@/components/admin/qualiopi/jury/squelettes-grilles";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { lireGrille, titreGrille } from "@/lib/qualiopi/jury/grilles";
import { codeCertification } from "@/lib/qualiopi/jury/instantane";
import { exigerAdmin } from "@/lib/session";
import { FINE, formaterNombre, INSECABLE } from "@/lib/typographie";

type Parametres = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Parametres): Promise<Metadata> {
  const { id } = await params;
  await exigerAdmin();
  const titre = await titreGrille(id);
  if (!titre) notFound();
  return { title: `${titre} · Grille d’évaluation` };
}

const epreuves = (n: number) => `${formaterNombre(n)}${INSECABLE}épreuve${n > 1 ? "s" : ""}`;

// Ce que les modifications changent pour les épreuves : une épreuve commencée (une note posée) garde sa copie figée, une
// autre prendra la grille telle qu'elle sera à sa première note
function portee(utilisee: number, figees: number): string {
  const autres = utilisee - figees;
  if (!figees)
    return utilisee > 1
      ? `Aucune n’est commencée${FINE}: chacune prendra la grille telle qu’elle sera à sa première note.`
      : `Elle n’est pas commencée${FINE}: elle prendra la grille telle qu’elle sera à sa première note.`;
  if (!autres)
    return utilisee > 1
      ? `Toutes sont commencées et gardent leur copie${FINE}: vos modifications ne s’y appliquent pas.`
      : `Elle est commencée et garde sa copie${FINE}: vos modifications ne s’y appliquent pas.`;
  const commencees = figees > 1 ? `${formaterNombre(figees)} épreuves commencées gardent leur version.` : "Une épreuve commencée garde sa version.";
  return `${commencees} Vos modifications s’appliqueront ${autres > 1 ? `aux ${formaterNombre(autres)} autres dès leur` : "à l’autre dès sa"} première note.`;
}

// Une grille d'évaluation : en-tête (titre, numéro de certification et bloc, menu « … » : dupliquer, archiver,
// supprimer), puis l'éditeur. Une grille qu'utilisent des épreuves le dit : celles qui ont déjà une copie figée (une
// note posée) gardent la leur, les autres prendront la grille telle qu'elle sera à leur première note.
export default function PageGrille({ params }: Parametres) {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-5 px-4 py-contenu sm:px-5">
      <Suspense fallback={<SqueletteGrille />}>
        <Grille params={params} />
      </Suspense>
    </main>
  );
}

async function Grille({ params }: Parametres) {
  await exigerAdmin();
  await connection();
  const { id } = await params;
  const g = await lireGrille(id);
  if (!g) notFound();
  const { archiveeLe, epreuves: utilisee, epreuvesFigees, ...grille } = g;
  const reperes = [codeCertification({ type: g.certificationType, code: g.certificationCode }), g.blocCode].filter(Boolean).join(" · ");

  return (
    <>
      <Link
        href="/admin/grilles"
        className="relative cible-tactile texte-meta -mb-2 inline-flex w-fit items-center gap-1.5 text-ink-3 transition-colors hover:text-ink"
      >
        <ArrowLeft className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
        Grilles d’évaluation
      </Link>
      <EntetePage
        titre={g.titre}
        description={reperes ? <span className="donnee">{reperes}</span> : undefined}
        menu={<ActionsGrille entete grille={{ id: g.id, titre: g.titre, epreuves: utilisee, archivee: archiveeLe !== null }} />}
      />

      {archiveeLe ? (
        <Alert variant="info" className="max-w-page-formulaire">
          <Archive strokeWidth={1.75} aria-hidden="true" />
          <AlertDescription>Grille archivée{FINE}: elle n’est plus proposée aux nouvelles épreuves.</AlertDescription>
        </Alert>
      ) : null}
      {utilisee ? (
        <Alert variant={epreuvesFigees ? "attention" : "info"} className="max-w-page-formulaire">
          <Lock strokeWidth={1.75} aria-hidden="true" />
          <AlertTitle>Utilisée par {epreuves(utilisee)}</AlertTitle>
          <AlertDescription>{portee(utilisee, epreuvesFigees)}</AlertDescription>
        </Alert>
      ) : null}

      <EditeurGrille key={g.id} grille={grille} />
    </>
  );
}
