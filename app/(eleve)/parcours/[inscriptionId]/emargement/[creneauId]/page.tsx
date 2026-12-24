import { ArrowRight, CalendarX2, Clock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { RafraichirAuxMoments } from "@/components/evenements/rafraichir";
import { LienContact, SiContact } from "@/components/contact";
import { dateLongue, heure, jusqua } from "@/components/eleve/format";
import { Etat } from "@/components/etat";
import { EtatVide } from "@/components/etat-vide";
import { ApercuSignature } from "@/components/qualiopi/apercu-signature";
import { EnteteEtape } from "@/components/qualiopi/entete-etape";
import { RejoindreCreneau } from "@/components/qualiopi/rejoindre-creneau";
import { SignerCreneau } from "@/components/qualiopi/signer-creneau";
import { suiteEtape, horaireCreneau } from "@/components/qualiopi/textes-parcours";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { prisma } from "@/lib/db";
import { fenetreReunion } from "@/lib/qualiopi/emargement-regles";
import { parcoursInscription } from "@/lib/qualiopi/parcours";
import { exigerUtilisateur } from "@/lib/session";
import { FINE, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Émargement" };

// Émargement d'un créneau de la session (lib/qualiopi/emargement.ts) : à signer dans la fenêtre réglée par l'organisme
// (l'heure de fermeture est dite sous l'intitulé). Signé : la signature, sa date et
// son heure. Pas encore ouvert : quand. Manqué : le dire, et à qui écrire.
export default async function PageEmargement({ params }: PageProps<"/parcours/[inscriptionId]/emargement/[creneauId]">) {
  const { inscriptionId, creneauId } = await params;
  const utilisateur = await exigerUtilisateur();
  await connection();
  const parcours = await parcoursInscription(utilisateur.id, inscriptionId);
  const creneau = parcours?.etapes.find((e) => e.cle === "emargement")?.creneaux?.find((c) => c.id === creneauId);
  if (!parcours || !creneau) notFound();
  const reunion = fenetreReunion(creneau);

  const signature =
    creneau.etat === "signe"
      ? await prisma.signatureEmargement.findUnique({
          where: { creneauId_inscriptionId: { creneauId, inscriptionId: parcours.id } },
          select: { trace: true, signeLe: true },
        })
      : null;
  const suite = parcours.prochaine?.href && parcours.prochaine.href !== creneau.href ? parcours.prochaine : null;

  return (
    <main className="grid mx-auto w-full max-w-page-formulaire content-start gap-carte px-page py-page">
      <EnteteEtape parcours={parcours} titre="Émargement" chapo={horaireCreneau(creneau)} />
      {/* La signature et « Rejoindre » s'ouvrent à l'heure dite, sans recharger la page */}
      <RafraichirAuxMoments
        moments={[creneau.ouvre, creneau.ferme, reunion.ouvre, reunion.ferme].map((d) => d.toISOString())}
        rendue={new Date().toISOString()}
      />
      <Card className="gap-5 px-5 py-5 sm:px-6">
        {creneau.intitule || creneau.etat === "a_signer" ? (
          <div className="grid gap-1">
            {creneau.intitule ? <h2 className="titre-carte">{typographie(creneau.intitule)}</h2> : null}
            {creneau.etat === "a_signer" ? (
              <p className="texte-meta text-ink-3">
                Signature ouverte <span className="font-medium text-ink-2 tabular-nums">{jusqua(creneau.ferme)}</span>
              </p>
            ) : null}
          </div>
        ) : null}

        <RejoindreCreneau creneau={creneau} />

        {creneau.etat === "a_signer" ? <SignerCreneau inscriptionId={parcours.id} creneauId={creneau.id} /> : null}

        {creneau.etat === "signe" ? (
          <>
            <Etat ton="succes">{signature ? `Signé le ${dateLongue(signature.signeLe)} à ${heure(signature.signeLe)}` : "Signé"}</Etat>
            {signature ? (
              <div className="w-full max-w-[600px] rounded-lg border border-line bg-surface">
                <ApercuSignature trace={signature.trace} libelle="Votre signature" />
              </div>
            ) : null}
          </>
        ) : null}

        {creneau.etat === "a_venir" ? (
          <EtatVide Icone={Clock} titre="Signature pas encore ouverte" alignement="gauche" className="py-1">
            {`Elle s’ouvre le ${dateLongue(creneau.ouvre)} à ${heure(creneau.ouvre)}`}
          </EtatVide>
        ) : null}

        {creneau.etat === "manque" ? (
          <EtatVide Icone={CalendarX2} titre="Ce créneau n’a pas été signé" alignement="gauche" className="py-1">
            <SiContact>
              {`Vous l’avez suivi${FINE}? `}
              <LienContact className="lien font-semibold text-ink">Écrivez-nous</LienContact>
            </SiContact>
          </EtatVide>
        ) : null}

        {suite && creneau.etat !== "a_signer" ? (
          <Link href={suite.href!} className={cn(buttonVariants({ variant: "outline" }), "self-start")}>
            {suiteEtape(suite)}
            <ArrowRight data-icon="inline-end" strokeWidth={1.75} aria-hidden="true" />
          </Link>
        ) : null}
      </Card>
    </main>
  );
}
