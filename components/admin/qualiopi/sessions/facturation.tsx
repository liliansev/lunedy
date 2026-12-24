import { ExternalLink, ReceiptText } from "lucide-react";
import Link from "next/link";
import { Actualiser, CreerBrouillon, OublierFacture } from "@/components/admin/qualiopi/sessions/facturation-actions";
import { buttonVariants } from "@/components/admin/controles";
import { Etat, type TonEtat } from "@/components/etat";
import { EtatVide } from "@/components/etat-vide";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { cardVariants } from "@/components/ui/card";
import type { facturationSession } from "@/lib/facturation";
import { FICHES, LIBELLES_STATUT_FACTURE, type StatutFacture } from "@/lib/facturation/outils";
import { euros } from "@/lib/qualiopi/documents/format";
import { FINE } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Onglet Facturation d'une session : ce que chaque payeur doit, un brouillon par payeur dans l'outil relié, puis l'état
// des factures relu chez l'outil. Lunedy n'émet pas de facture lui-même.

const CADRE = cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong");
const LIGNE = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 border-t border-line px-ligne py-3.5 first:border-t-0 max-[560px]:grid-cols-1";
const TONS: Record<StatutFacture, TonEtat> = { A_VERIFIER: "attention", BROUILLON: "creux", A_PAYER: "neutre", PAYEE: "succes" };
const REGLAGES = "/admin/reglages/facturation";

type Donnees = Awaited<ReturnType<typeof facturationSession>>;

export function SectionFacturation({ sessionId, donnees }: { sessionId: string; donnees: Donnees }) {
  const { connexion, factures, payeurs, ailleurs, tva } = donnees;
  const outil = connexion ? FICHES[connexion.outil] : null;
  const suivies = connexion && factures.some((f) => f.outil === connexion.outil && f.compteId === connexion.compteId);

  if (!outil && !factures.length)
    return (
      <div className={CADRE}>
        <EtatVide
          Icone={ReceiptText}
          titre="Aucun outil de facturation relié"
          action={
            <Link href={REGLAGES} className={buttonVariants()}>
              Relier Pennylane ou Qonto
            </Link>
          }
        >
          Vos factures s’y préparent en brouillon
        </EtatVide>
      </div>
    );

  return (
    <>
      {!outil ? (
        <Alert variant="attention">
          <AlertDescription>
            Aucun outil de facturation n’est relié.{" "}
            <Link href={REGLAGES} className="lien">
              Relier un outil
            </Link>
          </AlertDescription>
        </Alert>
      ) : !tva && payeurs.length ? (
        <Alert variant="attention">
          <AlertDescription>
            Choisissez votre mention de TVA avant de facturer.{" "}
            <Link href="/admin/reglages/organisme" className="lien">
              Ouvrir les réglages
            </Link>
          </AlertDescription>
        </Alert>
      ) : null}

      <h2 className="titre-carte text-ink">À facturer</h2>
      <div className={CADRE}>
        {payeurs.length ? (
          <ul aria-label="Payeurs à facturer">
            {payeurs.map((p) => (
              <li key={p.cle} className={LIGNE}>
                <div className="grid min-w-0 gap-1">
                  <p className="text-sm font-semibold text-pretty text-ink">
                    {p.nom}
                    <span className="font-normal tabular-nums text-ink-2">{` · ${euros(p.totalCentimes)}${tva === "assujetti" ? " TTC" : ""}`}</span>
                  </p>
                  <p className="texte-meta text-pretty text-ink-3">{p.lignes.map((l) => l.stagiaire).join(", ")}</p>
                  {p.manques.length ? <p className="texte-meta text-pretty text-warn-text">{`Manque${FINE}: ${p.manques.join(", ")}`}</p> : null}
                  {p.opco ? <p className="texte-meta text-pretty text-ink-3">{`Si l’OPCO vous paie directement, changez le client avant de valider`}</p> : null}
                </div>
                {outil ? (
                  <CreerBrouillon
                    sessionId={sessionId}
                    payeur={p.cle}
                    nom={p.nom}
                    totalCentimes={p.totalCentimes}
                    outil={outil.nom}
                    desactive={p.manques.length > 0 || !tva}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-ligne py-3.5 text-sm text-ink-2">{factures.length ? "Tout est facturé." : "Aucun stagiaire à facturer ici."}</p>
        )}
      </div>

      {factures.length ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="titre-carte text-ink">Factures</h2>
            {suivies ? <Actualiser sessionId={sessionId} /> : null}
          </div>
          <div className={CADRE}>
            <ul aria-label="Factures de la session">
              {factures.map((f) => {
                const fiche = FICHES[f.outil];
                const autreCompte = connexion?.outil !== f.outil || connexion.compteId !== f.compteId;
                return (
                  <li key={f.id} className={LIGNE}>
                    <div className="grid min-w-0 gap-1">
                      <p className="text-sm font-semibold text-pretty text-ink">
                        {f.payeur}
                        <span className="font-normal tabular-nums text-ink-2">{` · ${euros(f.montantCentimes)}`}</span>
                      </p>
                      <p className="texte-meta text-pretty text-ink-3">
                        {[f.numero, f.lignes.map((l) => l.inscription.user.name).join(", ")].filter(Boolean).join(" · ")}
                      </p>
                      {f.statut === "A_VERIFIER" ? (
                        <p className="texte-meta text-pretty text-ink-2">{`Création non confirmée. Cherchez ce brouillon chez ${fiche.nom}.`}</p>
                      ) : autreCompte ? (
                        <p className="texte-meta text-pretty text-ink-2">{`Créée avec un compte ${fiche.nom} qui n’est plus relié.`}</p>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                      <Etat ton={TONS[f.statut]}>{LIBELLES_STATUT_FACTURE[f.statut]}</Etat>
                      <a
                        href={fiche.accueil}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="lien relative inline-flex cible-tactile items-center gap-1.5 text-sm"
                      >
                        {fiche.nom}
                        <ExternalLink className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                        <span className="sr-only">(nouvel onglet)</span>
                      </a>
                      {f.statut === "A_VERIFIER" || autreCompte ? <OublierFacture id={f.id} payeur={f.payeur} outil={fiche.nom} /> : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      ) : null}

      {ailleurs.length ? (
        <>
          <h2 className="titre-carte text-ink">Hors de cet onglet</h2>
          <div className={CADRE}>
            <ul aria-label="Stagiaires non facturés ici">
              {ailleurs.map((a) => (
                <li key={a.inscriptionId} className="grid gap-0.5 border-t border-line px-ligne py-3 first:border-t-0">
                  <span className="text-sm text-ink">{a.stagiaire}</span>
                  <span className="texte-meta text-pretty text-ink-3">{a.raison}</span>
                </li>
              ))}
            </ul>
          </div>
        </>
      ) : null}
    </>
  );
}
