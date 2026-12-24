import { Download, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import { AncrePage } from "@/components/eleve/ancre-page";
import { CorpsOnglet, LienFacturation, LIGNE, Section } from "@/components/eleve/compte/section-compte";
import { SupprimerCompte } from "@/components/eleve/compte/supprimer-compte";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { lienPortail, lireCompte, PORTAIL_CREEM } from "@/lib/compte";
import { exigerUtilisateur } from "@/lib/session";
import { FINE } from "@/lib/typographie";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Mes données" };

// Onglet « Données » de Mon compte (2026-12-11) : l'export de tout le compte, puis sa suppression. Une ligne de texte
// par section au plus (2026-11-13) : le détail (contenu du fichier, ce que la suppression efface) se lit dans le fichier
// et dans la fenêtre de confirmation. Toujours le compte réel, aperçu ou non.
export default async function PageDonnees() {
  const utilisateur = await exigerUtilisateur();
  const compte = await lireCompte(utilisateur.id);
  // Où résilier un abonnement qui court encore ; deux abonnements chez deux prestataires : un bouton chacun.
  const portailStripe = lienPortail(utilisateur.email);
  const resiliations = [
    compte.abonnements.creem ? { lien: PORTAIL_CREEM, suite: " récent" } : null,
    compte.abonnements.stripe && portailStripe ? { lien: portailStripe, suite: " précédent" } : null,
  ].filter((r) => r !== null);

  return (
    <CorpsOnglet>
      {/* « /compte#suppression » d'avant les onglets mène ici (components/eleve/compte/anciennes-ancres.tsx) */}
      <AncrePage ancres={["suppression"]} />
      <Section id="donnees" titre="Mes données" description="Tout votre compte dans un fichier">
        <div className={LIGNE}>
          <a href="/api/compte/donnees" download className={buttonVariants({ variant: "outline" })}>
            <Download data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
            Télécharger mes données
          </a>
        </div>
      </Section>

      <Section id="suppression" titre="Supprimer mon compte" description={<>Définitif{FINE}: rien ne pourra être restauré</>}>
        <div className={cn(LIGNE, "grid gap-4")}>
          {utilisateur.role === "ADMIN" ? (
            <p className="texte-meta text-ink-3">Le compte de l’équipe ne se supprime pas depuis l’espace élève</p>
          ) : compte.abonnements.creem || compte.abonnements.stripe ? (
            <Alert variant="attention">
              <TriangleAlert strokeWidth={1.75} aria-hidden="true" />
              <AlertTitle>Votre abonnement est en cours</AlertTitle>
              <AlertDescription>
                Résiliez-le d’abord dans votre espace de facturation, sinon il continuerait d’être prélevé. Revenez ensuite supprimer votre compte.
              </AlertDescription>
              {/* Hors de la description, qui souligne ses liens : c'est un bouton */}
              {resiliations.length ? (
                <div className="col-start-2 flex flex-wrap gap-2 pt-3">
                  {resiliations.map(({ lien, suite }) => (
                    <LienFacturation key={lien} href={lien} petit>
                      Résilier mon abonnement{resiliations.length > 1 ? suite : ""}
                    </LienFacturation>
                  ))}
                </div>
              ) : null}
            </Alert>
          ) : (
            <SupprimerCompte email={utilisateur.email} />
          )}
        </div>
      </Section>
    </CorpsOnglet>
  );
}
