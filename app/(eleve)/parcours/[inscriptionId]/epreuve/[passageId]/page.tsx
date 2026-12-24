import { ArrowRight, CalendarX2, Hourglass } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { LienContact, SiContact } from "@/components/contact";
import { dateCourte, dateLongue, heure } from "@/components/eleve/format";
import { Etat } from "@/components/etat";
import { EtatVide } from "@/components/etat-vide";
import { ApercuSignature } from "@/components/qualiopi/apercu-signature";
import { EnteteEtape } from "@/components/qualiopi/entete-etape";
import { AutoEvaluation } from "@/components/qualiopi/jury/auto-evaluation";
import { ConvocationEpreuve } from "@/components/qualiopi/jury/convocation-epreuve";
import { ResultatEpreuve } from "@/components/qualiopi/jury/resultat-epreuve";
import { SignerResultat } from "@/components/qualiopi/jury/signer-resultat";
import { actionEtape, horaireCreneau } from "@/components/qualiopi/textes-parcours";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { autoEvaluationOuverte, passageDuCandidat } from "@/lib/qualiopi/jury/candidat";
import { lienPassage, parcoursInscription } from "@/lib/qualiopi/parcours";
import { exigerUtilisateur } from "@/lib/session";
import { FINE } from "@/lib/typographie";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Épreuve de certification" };

// Épreuve de certification du candidat (lib/qualiopi/jury/candidat.ts). Avant le gel : la convocation (date, lieu ou
// visio, déroulé, livrable) et l'auto-évaluation facultative tant que le passage n'a pas commencé ; passage commencé :
// « Résultat à venir ». Grille gelée par le jury : le résultat, la grille en PDF et la signature du candidat (une fois).
// Absent : le dire, et à qui écrire. Avant le gel, aucune note du jury n'est lue pour cette page.
export default async function PageEpreuve({ params }: PageProps<"/parcours/[inscriptionId]/epreuve/[passageId]">) {
  const { inscriptionId, passageId } = await params;
  const utilisateur = await exigerUtilisateur();
  await connection();
  const [parcours, passage] = await Promise.all([parcoursInscription(utilisateur.id, inscriptionId), passageDuCandidat(utilisateur.id, passageId)]);
  if (!parcours || !passage || passage.inscriptionId !== parcours.id) notFound();

  const maintenant = new Date();
  const { resultat } = passage;
  const absent = passage.statut === "ABSENT" && !resultat;
  const ouverte = autoEvaluationOuverte(passage, maintenant);
  const commence = !passage.figeLe && !absent && (passage.statut === "PASSE" || (passage.debut !== null && passage.debut <= maintenant));
  const chapo = passage.debut ? (passage.fin ? horaireCreneau({ debut: passage.debut, fin: passage.fin }) : dateLongue(passage.debut)) : "Date à venir";
  const ici = lienPassage(parcours.id, passage.id);
  const suite = parcours.prochaine?.href && parcours.prochaine.href !== ici ? parcours.prochaine : null;

  return (
    <main className="grid mx-auto w-full max-w-page-formulaire content-start gap-carte px-page py-page">
      <EnteteEtape parcours={parcours} titre="Épreuve de certification" chapo={chapo} />

      {resultat ? (
        <>
          <ResultatEpreuve passage={passage} resultat={resultat} />
          <Card className="gap-4 px-5 py-5 sm:px-6">
            <h2 className="titre-carte">Votre signature</h2>
            {passage.signature ? (
              <>
                <Etat ton="succes">{`Signé le ${dateLongue(passage.signature.signeLe)} à ${heure(passage.signature.signeLe)}`}</Etat>
                <div className="w-full max-w-[600px] rounded-lg border border-line bg-surface">
                  <ApercuSignature trace={passage.signature.trace} libelle="Votre signature" />
                </div>
              </>
            ) : (
              <SignerResultat inscriptionId={parcours.id} passageId={passage.id} />
            )}
          </Card>
        </>
      ) : null}

      {absent ? (
        <Card className="px-5 py-5 sm:px-6">
          <EtatVide Icone={CalendarX2} titre="Vous étiez absent à l’épreuve" alignement="gauche" className="py-1">
            <SiContact>
              {`Une question${FINE}? `}
              <LienContact className="lien font-semibold text-ink">Écrivez-nous</LienContact>
            </SiContact>
          </EtatVide>
        </Card>
      ) : null}

      {!resultat && !absent ? (
        <>
          {commence ? (
            <Card className="px-5 py-5 sm:px-6">
              <EtatVide Icone={Hourglass} titre="Résultat à venir" alignement="gauche" className="py-1">
                Affiché dès la signature du jury
              </EtatVide>
            </Card>
          ) : null}
          <ConvocationEpreuve passage={passage} />
          {ouverte ? (
            <AutoEvaluation
              inscriptionId={parcours.id}
              passageId={passage.id}
              competences={passage.grille.competences.map((c) => ({ id: c.id, code: c.code, intitule: c.intitule, criteres: c.criteres }))}
              echelle={passage.grille.bareme.echelle}
              initiales={passage.autoEvaluation}
              enregistreLe={passage.autoEvaluationLe}
            />
          ) : passage.autoEvaluationLe ? (
            <p className="texte-meta text-ink-3">{`Auto-évaluation envoyée le ${dateCourte(passage.autoEvaluationLe)}`}</p>
          ) : null}
        </>
      ) : null}

      {suite && (passage.signature || absent) ? (
        <Link href={suite.href!} className={cn(buttonVariants(), "self-start")}>
          {actionEtape(suite)}
          <ArrowRight data-icon="inline-end" strokeWidth={1.75} aria-hidden="true" />
        </Link>
      ) : null}
    </main>
  );
}
