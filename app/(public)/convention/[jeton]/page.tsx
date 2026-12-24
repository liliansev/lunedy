import { FileX2, KeyRound } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CadrePublic } from "@/components/auth/cadre-public";
import { PiedCarte } from "@/components/auth/pied-carte";
import { LienDocument, SignerConvention } from "@/components/convention/signer-convention";
import { Etat } from "@/components/etat";
import { EtatVide } from "@/components/etat-vide";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { jourLong } from "@/lib/qualiopi/documents/format";
import { conventionDuJeton } from "@/lib/qualiopi/lien-convention";
import { demandeParLien } from "@/lib/qualiopi/signature-convention";
import { FINE, INSECABLE, typographie } from "@/lib/typographie";

// Lecture et signature d'une convention ou d'un contrat par son lien personnel, sans session. Jamais indexée.

export const metadata: Metadata = { title: "Document à signer", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function PageConvention({ params }: PageProps<"/convention/[jeton]">) {
  return (
    <CadrePublic>
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-carte" />}>
        <Demande params={params} />
      </Suspense>
    </CadrePublic>
  );
}

async function Demande({ params }: { params: PageProps<"/convention/[jeton]">["params"] }) {
  await connection();
  const { jeton } = await params;
  const id = conventionDuJeton(jeton);
  const d = id ? await demandeParLien(id) : null;
  if (!d) notFound();
  const contrat = d.modele === "contrat";
  const aSigner = d.statut === "ENVOYEE" && d.inscription.statut !== "ABANDON";
  const clos = d.statut === "ANNULEE" || (d.statut === "ENVOYEE" && !aSigner);
  const signeLe = d.organismeSigneLe ?? d.clientSigneLe;
  const document = `/api/qualiopi/conventions/${jeton}`;

  return (
    <>
      <header className="grid gap-2">
        <h1 className="titre-page text-balance">{contrat ? "Contrat de formation" : "Convention de formation"}</h1>
        <p className="text-pretty text-ink-2">{typographie(d.organisme)}</p>
      </header>
      <Card className="gap-0 overflow-hidden py-0">
        <div className="grid gap-5 p-6 sm:p-8">
          <div className="grid gap-1">
            <h2 className="titre-carte text-pretty">{typographie(d.inscription.session.formation.titre)}</h2>
            <p className="texte-meta text-pretty text-ink-3">
              Du {jourLong(d.inscription.session.debut)} au {jourLong(d.inscription.session.fin)}
            </p>
            {contrat ? null : (
              <p className="texte-meta text-ink-3">
                Stagiaire{FINE}: {d.inscription.user.name}
              </p>
            )}
          </div>
          {aSigner ? (
            <SignerConvention
              jeton={jeton}
              document={document}
              contrat={contrat}
              nom={d.signataireNom}
              qualite={d.signataireQualite ?? ""}
              lu={!!d.consulteLe}
            />
          ) : null}
          {d.statut === "SIGNEE_CLIENT" || d.statut === "COMPLETE" ? (
            <div className="grid justify-items-start gap-4">
              <Etat ton="succes" multiligne>
                {d.statut === "COMPLETE" ? `${contrat ? "Signé" : "Signée"} des deux parties` : "Votre signature est enregistrée"}
                {signeLe ? ` le${INSECABLE}${jourLong(signeLe)}` : ""}
              </Etat>
              {d.statut === "COMPLETE" ? null : (
                <p className="text-pretty text-ink-2">L’organisme signe à son tour, puis vous recevez l’exemplaire complet par e-mail à {d.signataireEmail}.</p>
              )}
              <LienDocument href={document}>{d.statut === "COMPLETE" ? "Ouvrir l’exemplaire signé" : "Relire le document"}</LienDocument>
            </div>
          ) : null}
          {clos ? (
            <div className="grid justify-items-start gap-3">
              <EtatVide
                Icone={FileX2}
                titre={d.organismeSigneLe ? "Ce document a été remplacé" : "Ce document n’est plus à signer"}
                alignement="gauche"
                className="py-1"
              >
                {d.organismeSigneLe ? "Votre exemplaire signé reste disponible" : "Contactez votre organisme de formation"}
              </EtatVide>
              {d.organismeSigneLe ? <LienDocument href={document}>Ouvrir l’exemplaire signé</LienDocument> : null}
            </div>
          ) : null}
        </div>
        {aSigner ? <PiedCarte Icone={KeyRound}>Lien personnel. La signature garde la date, l’adresse IP et le navigateur.</PiedCarte> : null}
      </Card>
    </>
  );
}
