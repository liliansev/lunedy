import { FileText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { type ChoixAttestation, LigneAttestations } from "@/components/eleve/compte/ligne-attestations";
import { CorpsOnglet, TeteOnglet } from "@/components/eleve/compte/section-compte";
import { dateCourte } from "@/components/eleve/format";
import { Liste, TuileIcone } from "@/components/eleve/liste";
import { PastilleFormation } from "@/components/eleve/pastille-formation";
import { EtatVide } from "@/components/etat-vide";
import { buttonVariants } from "@/components/ui/button";
import { cardVariants } from "@/components/ui/card";
import { type AttestationsDeFormation, attestationsDuCompte, type EtatAttestation } from "@/lib/attestations";
import { lireProfil } from "@/lib/compte";
import { lireReglagesQualiopi } from "@/lib/qualiopi/organisme";
import { exigerUtilisateur } from "@/lib/session";
import { dateInsecable, FINE, INSECABLE, pourcentage } from "@/lib/typographie";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Mes attestations" };

// Onglet « Attestations » de Mon compte. Ancienne page « Mes documents » (/documents, qui renvoie ici) : les
// attestations d'inscription et de fin de formation que l'élève édite lui-même (lib/attestations), au nom de la société
// des réglages « organisme ». Une ligne par formation (2026-12-10, « fais une liste simple ») qui ouvre un menu
// (components/eleve/compte/ligne-attestations.tsx) ; une attestation éditée reste téléchargeable telle quelle, accès
// terminé ou non. Nom, entreprise et adresse se règlent dans l'onglet Profil : une ligne les rappelle, avec un lien.
// L'aperçu de « Voir en tant que » s'applique ici (lib/apercu.ts) : PDF marqués « aperçu », sans numéro.
export default async function PageAttestations() {
  const utilisateur = await exigerUtilisateur();
  const [lignes, { organisme }, profil] = await Promise.all([attestationsDuCompte(utilisateur.id), lireReglagesQualiopi(), lireProfil(utilisateur.id)]);
  const apercu = Boolean(utilisateur.apercu);

  return (
    <CorpsOnglet>
      <TeteOnglet titre="Attestations">Pour votre employeur ou un financeur</TeteOnglet>
      {!organisme.raisonSociale ? (
        <div className={cn(cardVariants(), "px-5 py-4")}>
          <p className="texte-meta text-pretty text-ink-2">Les attestations ne sont pas encore disponibles. Écrivez-nous, nous vous en enverrons une.</p>
        </div>
      ) : lignes.length ? (
        <div className="grid gap-3">
          <Liste aria-label="Vos formations">
            {lignes.map((l) => (
              <LigneAttestations
                key={l.formationId}
                formationId={l.formationId}
                formation={l.titre}
                visuel={
                  l.formation ? (
                    <PastilleFormation
                      titre={l.formation.titre}
                      motTitre={l.formation.motTitre}
                      couleur={l.formation.couleur}
                      terminee={Boolean(l.formation.termineeLe)}
                    />
                  ) : (
                    <TuileIcone>
                      <FileText strokeWidth={1.75} />
                    </TuileIcone>
                  )
                }
                sous={avancee(l)}
                inscription={choix(l.inscription)}
                fin={choix(l.fin)}
                continuer={l.formation && !l.formation.termineeLe && l.formation.acces.etat !== "termine" ? `/formations/${l.formation.slug}` : null}
                apercu={apercu}
              />
            ))}
          </Liste>
          <p className="texte-meta text-pretty text-ink-3">
            {apercu ? (
              <>
                Aperçu{FINE}: chaque PDF est marqué «{INSECABLE}aperçu{INSECABLE}», sans numéro ni enregistrement.
              </>
            ) : (
              <>
                Établies au nom de {[utilisateur.nom, profil.societe].filter(Boolean).join(", ")}.{" "}
                <Link href="/compte" className="lien">
                  {profil.societe || profil.adresse ? "Modifier" : "Ajouter une entreprise"}
                  <span className="sr-only"> dans le profil</span>
                </Link>
              </>
            )}
          </p>
        </div>
      ) : (
        <div className={cardVariants()}>
          <EtatVide
            Icone={FileText}
            titre="Aucune attestation pour l’instant"
            action={
              <Link href="/" className={buttonVariants({ variant: "outline" })}>
                Revenir à l’accueil
              </Link>
            }
          >
            Elles viendront avec votre formation
          </EtatVide>
        </div>
      )}
    </CorpsOnglet>
  );
}

// Seconde ligne de la formation : terminée (et quand), accès terminé, sinon où l'élève en est.
function avancee({ formation: f }: AttestationsDeFormation): string {
  if (!f) return "Formation plus en ligne";
  if (f.termineeLe) return `Terminée le ${dateInsecable(dateCourte(f.termineeLe))}`;
  if (f.acces.etat === "termine") return "Accès terminé";
  return `${pourcentage(f.totalLecons ? (f.terminees / f.totalLecons) * 100 : 0)} terminé`;
}

// Dates écrites ici, à l'heure de Paris, pour le menu (composant client)
function choix(etat: EtatAttestation | null): ChoixAttestation | null {
  if (!etat) return null;
  if (etat.mode === "attendre") return etat;
  const editee = etat.editeeLe ? dateInsecable(dateCourte(etat.editeeLe)) : null;
  return etat.mode === "garder" ? { mode: "garder", code: etat.code, editee: editee ?? "" } : { mode: "editer", editee };
}
