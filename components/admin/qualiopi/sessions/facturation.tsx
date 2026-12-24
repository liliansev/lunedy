import { ChevronDown, ExternalLink, ReceiptText } from "lucide-react";
import Link from "next/link";
import { Actualiser, CreerBrouillon, CreerBrouillons, OublierFacture } from "@/components/admin/qualiopi/sessions/facturation-actions";
import { buttonVariants } from "@/components/admin/controles";
import { Etat, type TonEtat } from "@/components/etat";
import { EtatVide } from "@/components/etat-vide";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { cardVariants } from "@/components/ui/card";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@/components/ui/collapsible";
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

// « Stagiaire : Inès Belkacem » : le nom en gras au-dessus est celui du payeur
const stagiaires = (noms: string[]) => `Stagiaire${noms.length > 1 ? "s" : ""}${FINE}: ${noms.join(", ")}`;

type Donnees = Awaited<ReturnType<typeof facturationSession>>;

export function SectionFacturation({ sessionId, donnees }: { sessionId: string; donnees: Donnees }) {
  const { connexion, factures, payeurs, ailleurs, tva } = donnees;
  const outil = connexion ? FICHES[connexion.outil] : null;
  const suivie = (f: Donnees["factures"][number]) => connexion?.outil === f.outil && connexion.compteId === f.compteId;
  // Une facture relisible se supprime chez l'outil ; sans outil relié, relier le compte suffit à reprendre le suivi
  const retirable = (f: Donnees["factures"][number]) =>
    f.statut === "A_VERIFIER" ? !(suivie(f) && FICHES[f.outil].retrouvable) : Boolean(connexion) && !suivie(f);
  const colonneRetrait = factures.some(retirable);
  const ttc = tva === "assujetti" ? " TTC" : "";
  const prets = tva ? payeurs.filter((p) => !p.manques.length) : [];

  if (!outil && !factures.length)
    return (
      <div className={CADRE}>
        <EtatVide
          Icone={ReceiptText}
          titre="Aucun outil de facturation relié"
          action={
            <Link href={REGLAGES} className={buttonVariants()}>
              Relier un outil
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
            <Link href={REGLAGES} className="lien relative inline-block cible-tactile whitespace-nowrap">
              Relier un outil
            </Link>
          </AlertDescription>
        </Alert>
      ) : !tva && payeurs.length ? (
        <Alert variant="attention">
          <AlertDescription>
            Choisissez votre mention de TVA avant de facturer.{" "}
            <Link href="/admin/reglages/organisme" className="lien relative inline-block cible-tactile whitespace-nowrap">
              Ouvrir les réglages
            </Link>
          </AlertDescription>
        </Alert>
      ) : null}

      {/* L'onglet dit déjà « Facturation » : le titre ne sert qu'à distinguer des factures déjà préparées */}
      <div className={cn("flex flex-wrap items-center justify-between gap-x-4 gap-y-2", !factures.length && prets.length < 2 && "sr-only")}>
        <h2 className="titre-carte text-ink">À facturer</h2>
        {outil && prets.length > 1 ? (
          <CreerBrouillons
            sessionId={sessionId}
            outil={outil.nom}
            payeurs={prets.map(({ cle, nom, totalCentimes }) => ({ cle, nom, totalCentimes }))}
            total={`${euros(prets.reduce((somme, p) => somme + p.totalCentimes, 0))}${ttc}`}
          />
        ) : null}
      </div>
      <div className={CADRE}>
        {payeurs.length ? (
          <ul aria-label="Payeurs à facturer">
            {payeurs.map((p) => (
              <li key={p.cle} className={cn(LIGNE, "max-[560px]:grid-cols-[minmax(0,1fr)_auto]")}>
                <div className="grid min-w-0 gap-1">
                  <p className="text-sm font-semibold text-pretty text-ink">
                    {p.nom}
                    <span className="font-normal tabular-nums text-ink-2">{` · ${euros(p.totalCentimes)}${ttc}`}</span>
                  </p>
                  {/* Un particulier paie pour lui-même : son nom, déjà en gras, ne se répète pas */}
                  {p.lignes.length === 1 && p.lignes[0]?.stagiaire === p.nom ? null : (
                    <p className="texte-meta text-pretty text-ink-3">{stagiaires(p.lignes.map((l) => l.stagiaire))}</p>
                  )}
                  {p.manques.length ? <p className="texte-meta text-pretty text-warn-text">{`Manque${FINE}: ${p.manques.join(", ")}`}</p> : null}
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
          <p className="px-ligne py-3.5 text-sm text-ink-2">{factures.length ? "Plus rien à facturer." : "Aucun stagiaire à facturer ici."}</p>
        )}
      </div>
      {outil && payeurs.some((p) => p.opco) ? (
        <p className="texte-meta max-w-texte text-pretty text-ink-3">{`Si un OPCO vous paie directement, changez le client du brouillon chez ${outil.nom}.`}</p>
      ) : null}

      {factures.length ? (
        <>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="titre-carte text-ink">Factures</h2>
            {factures.some(suivie) ? <Actualiser sessionId={sessionId} /> : null}
          </div>
          <div className={CADRE}>
            <ul aria-label="Factures de la session">
              {factures.map((f) => {
                const fiche = FICHES[f.outil];
                return (
                  <li key={f.id} className={LIGNE}>
                    <div className="grid min-w-0 gap-1">
                      <p className="text-sm font-semibold text-pretty text-ink">
                        {f.payeur}
                        <span className="font-normal tabular-nums text-ink-2">{` · ${euros(f.montantCentimes)}${ttc}`}</span>
                      </p>
                      <p className="texte-meta text-pretty text-ink-3">
                        {[f.numero, stagiaires(f.lignes.map((l) => l.inscription.user.name))].filter(Boolean).join(" · ")}
                      </p>
                      {f.statut === "A_VERIFIER" ? (
                        <p className="texte-meta text-pretty text-ink-2">
                          {suivie(f) && fiche.retrouvable
                            ? "Création non confirmée. Actualisez pour retrouver ce brouillon."
                            : `Création non confirmée. Si ce brouillon existe chez ${fiche.nom}, supprimez-le, puis retirez cette ligne.`}
                        </p>
                      ) : !suivie(f) ? (
                        <p className="texte-meta text-pretty text-ink-2">{`Reliez de nouveau ce compte ${fiche.nom} pour suivre cette facture.`}</p>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
                      <span className="min-[560px]:w-20">
                        <Etat ton={TONS[f.statut]}>{LIBELLES_STATUT_FACTURE[f.statut]}</Etat>
                      </span>
                      <span className="min-[560px]:w-34">
                        <a
                          href={fiche.accueil}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="lien relative inline-flex cible-tactile items-center gap-1.5 text-sm"
                        >
                          {`Ouvrir ${fiche.nom}`}
                          <ExternalLink className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                          <span className="sr-only">(nouvel onglet)</span>
                        </a>
                      </span>
                      {colonneRetrait ? (
                        <span className="empty:hidden min-[560px]:w-18 min-[560px]:empty:block">
                          {retirable(f) ? <OublierFacture id={f.id} payeur={f.payeur} outil={fiche.nom} relier={f.statut !== "A_VERIFIER"} /> : null}
                        </span>
                      ) : null}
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
          {/* Rien à y faire : la liste reste repliée tant qu'il y a des factures à préparer ou à suivre */}
          <Collapsible className={cn(CADRE, "mt-3")} defaultOpen={!payeurs.length && !factures.length}>
            <h2>
              <CollapsibleTrigger className="flex min-h-11 w-full items-center justify-between gap-3 px-ligne py-2.5 text-left text-sm font-semibold text-ink hover:bg-hover">
                <span>
                  {`Non facturés ici `}
                  <span className="font-normal text-ink-3 tabular-nums">{ailleurs.length}</span>
                </span>
                <ChevronDown data-chevron className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
              </CollapsibleTrigger>
            </h2>
            <CollapsiblePanel>
              <ul aria-label="Stagiaires non facturés ici" className="border-t border-line">
                {ailleurs.map((a) => (
                  <li key={a.inscriptionId} className="grid gap-0.5 border-t border-line px-ligne py-3 first:border-t-0">
                    <span className="text-sm text-ink">{a.stagiaire}</span>
                    <span className="texte-meta text-pretty text-ink-3">{a.raison}</span>
                  </li>
                ))}
              </ul>
            </CollapsiblePanel>
          </Collapsible>
        </>
      ) : null}
    </>
  );
}
