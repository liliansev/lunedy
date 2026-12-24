import { CalendarX2, Clock, KeyRound } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CadrePublic } from "@/components/auth/cadre-public";
import { PiedCarte } from "@/components/auth/pied-carte";
import { dateLongue, heure, jusqua } from "@/components/eleve/format";
import { SignerParLien } from "@/components/emargement/signer-par-lien";
import { EtatVide } from "@/components/etat-vide";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { prisma } from "@/lib/db";
import { etatCreneau, fenetreSignature } from "@/lib/qualiopi/emargement-regles";
import { creneauDuJeton } from "@/lib/qualiopi/lien-emargement";
import { lireFenetreEmargement } from "@/lib/qualiopi/organisme";
import { INSECABLE, typographie } from "@/lib/typographie";

// Signature d'un créneau depuis le QR code ou le lien du formateur, sans session. La page ne nomme aucun stagiaire :
// chacun donne l'adresse e-mail de son inscription. Jamais indexée.

export const metadata: Metadata = { title: "Émargement", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function PageEmargementLien({ params }: PageProps<"/emargement/[jeton]">) {
  return (
    <CadrePublic>
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-carte" />}>
        <Creneau params={params} />
      </Suspense>
    </CadrePublic>
  );
}

async function Creneau({ params }: { params: PageProps<"/emargement/[jeton]">["params"] }) {
  await connection();
  const { jeton } = await params;
  const id = creneauDuJeton(jeton);
  const [creneau, fenetre] = await Promise.all([
    id ? prisma.creneauEmargement.findUnique({ where: { id }, select: { debut: true, fin: true, intitule: true, session: { select: { nom: true } } } }) : null,
    lireFenetreEmargement(),
  ]);
  if (!creneau) notFound();
  const etat = etatCreneau(creneau, false, fenetre);
  const { ouvre, ferme } = fenetreSignature(creneau, fenetre);

  return (
    <>
      <header className="grid gap-2">
        <h1 className="titre-page text-balance">Signer ma présence</h1>
        <p className="text-pretty text-ink-2">
          {dateLongue(creneau.debut)}, <span className="donnee">{heure(creneau.debut)}</span> à{INSECABLE}
          <span className="donnee">{heure(creneau.fin)}</span>
        </p>
      </header>
      <Card className="gap-0 overflow-hidden py-0">
        <div className="grid gap-5 p-6 sm:p-8">
          <div className="grid gap-1">
            <h2 className="titre-carte text-pretty">{typographie(creneau.session.nom)}</h2>
            {creneau.intitule ? <p className="texte-meta text-ink-3">{typographie(creneau.intitule)}</p> : null}
          </div>
          {etat === "a_signer" ? <SignerParLien jeton={jeton} /> : null}
          {etat === "a_venir" ? (
            <EtatVide Icone={Clock} titre="Signature pas encore ouverte" alignement="gauche" className="py-1">
              {`Elle s’ouvre le ${dateLongue(ouvre)} à ${heure(ouvre)}`}
            </EtatVide>
          ) : null}
          {etat === "manque" ? (
            <EtatVide Icone={CalendarX2} titre="La signature est close" alignement="gauche" className="py-1">
              Prévenez votre organisme de formation
            </EtatVide>
          ) : null}
        </div>
        {etat === "a_signer" ? (
          <PiedCarte Icone={KeyRound}>
            Signature ouverte <span className="font-medium text-ink tabular-nums">{jusqua(ferme)}</span>. Elle garde l’heure, l’adresse IP et le navigateur.
          </PiedCarte>
        ) : null}
      </Card>
    </>
  );
}
