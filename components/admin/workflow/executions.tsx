"use client";

import { ChevronLeft, ChevronRight, History, RotateCw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState, useTransition } from "react";
import { executionsAction } from "@/app/(admin)/admin/automatisations/actions";
import { Button } from "@/components/admin/controles";
import { ERREUR_RESEAU } from "@/components/admin/workflow/commun";
import { quandParis } from "@/components/admin/workflow/format";
import { ControleSegmente } from "@/components/controle-segmente";
import { Etat, type TonEtat } from "@/components/etat";
import { EtatVide } from "@/components/etat-vide";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { cardVariants } from "@/components/ui/card";
import { Pagination, PaginationNext, PaginationPrevious } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ExecutionsWorkflow } from "@/lib/automatisations-admin";
import { emailInsecable, formaterNombre } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import type { FiltreExecutions } from "@/lib/validations/automatisations";

// Onglet « Exécutions » de la toile : une ligne par membre passé dans l'automatisation, la plus récente d'abord, filtrée
// par statut (contrôle segmenté avec les compteurs). Tableau (membre, étape atteinte, statut, démarrée) dès 640 px de
// conteneur, une carte par exécution en dessous. Le statut se lit dans son mot et son détail ; l'erreur et la reprise
// prévue, sous l'étape atteinte.

const STATUT: Record<string, { ton: TonEtat; libelle: string; detail?: string }> = {
  EN_COURS: { ton: "succes", libelle: "En cours", detail: "une étape se fait" },
  EN_ATTENTE: { ton: "creux", libelle: "En attente" },
  TERMINEE: { ton: "neutre", libelle: "Terminée" },
  ECHEC: { ton: "erreur", libelle: "Échec", detail: "abandonnée" },
  ARRETEE: { ton: "attention", libelle: "Arrêtée" },
};

type Compteurs = { total: number; enCours: number; terminees: number; echecs: number; arretees: number };

const CADRE = cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong");

export function ExecutionsWorkflowListe({ id, compteurs }: { id: string; compteurs: Compteurs }) {
  const [page, setPage] = useState(1);
  const [filtre, setFiltre] = useState<FiltreExecutions>("toutes");
  const [donnees, setDonnees] = useState<ExecutionsWorkflow | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();

  const charger = useCallback(
    (p: number, statut: FiltreExecutions) =>
      demarrer(async () => {
        setErreur(null);
        try {
          const r = await executionsAction({ id, page: p, statut });
          if (!r.ok) return void setErreur(r.erreur);
          setDonnees(r.donnees);
        } catch (e) {
          console.error(e);
          setErreur(ERREUR_RESEAU);
        }
      }),
    [id],
  );

  // Relu quand la page, le filtre ou les compteurs (nouvelle exécution, relue par la toile) changent
  useEffect(() => {
    charger(page, filtre);
  }, [charger, page, filtre, compteurs.total]);

  const filtres = (
    <ControleSegmente
      etiquette="Filtrer les exécutions par statut"
      intitule="Statut"
      valeur={filtre}
      onChange={(v) => {
        setFiltre(v as FiltreExecutions);
        setPage(1);
      }}
      elements={[
        { valeur: "toutes", libelle: "Toutes", compteur: formaterNombre(compteurs.total) },
        { valeur: "en-cours", libelle: "En cours", compteur: formaterNombre(compteurs.enCours) },
        { valeur: "terminees", libelle: "Terminées", compteur: formaterNombre(compteurs.terminees) },
        { valeur: "echecs", libelle: "Échecs", compteur: formaterNombre(compteurs.echecs) },
        { valeur: "arretees", libelle: "Arrêtées", compteur: formaterNombre(compteurs.arretees) },
      ]}
    />
  );

  let corps;
  if (erreur) {
    corps = (
      <div className="grid justify-items-start gap-3">
        <Alert variant="erreur">
          <AlertDescription>{erreur}</AlertDescription>
        </Alert>
        <Button variant="outline" onClick={() => charger(page, filtre)}>
          <RotateCw strokeWidth={1.75} aria-hidden="true" />
          Réessayer
        </Button>
      </div>
    );
  } else if (!donnees) {
    corps = (
      <div className={cn(CADRE, "grid")} aria-busy="true">
        <p className="sr-only" role="status">
          Chargement des exécutions…
        </p>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="grid gap-1.5 border-b border-line px-4 py-3 last:border-b-0">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-3 w-64 max-w-full" />
          </div>
        ))}
      </div>
    );
  } else if (!donnees.total) {
    corps = (
      <div className={CADRE}>
        <EtatVide Icone={History} titre={filtre === "toutes" ? "Aucune exécution pour l’instant" : "Aucune exécution de ce statut"}>
          {filtre === "toutes" ? "Chaque membre concerné apparaîtra ici" : "Choisissez un autre statut, ou Toutes"}
        </EtatVide>
      </div>
    );
  } else {
    corps = (
      <div className={cn("grid gap-3", enCours && "opacity-70")} aria-busy={enCours || undefined}>
        {/* Étroit : une carte par exécution */}
        <ul className={cn(CADRE, "grid @min-[640px]:hidden")} aria-label="Exécutions">
          {donnees.lignes.map((x) => (
            <li key={x.id} className="grid gap-1.5 border-b border-line px-4 py-3 last:border-b-0">
              <div className="flex min-w-0 items-start justify-between gap-3">
                <Membre x={x} />
                <StatutExecution statut={x.statut} />
              </div>
              <EtapeAtteinte x={x} />
              <span className="donnee text-ink-3">{quandParis(x.createdAt)}</span>
            </li>
          ))}
        </ul>
        {/* Large : un tableau */}
        <div className={cn(CADRE, "hidden @min-[640px]:block")}>
          <Table etiquette="Exécutions" className="table-fixed">
            <colgroup>
              <col className="w-[30%]" />
              <col />
              <col className="w-[180px]" />
              <col className="w-[150px]" />
            </colgroup>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead scope="col">Membre</TableHead>
                <TableHead scope="col">Étape atteinte</TableHead>
                <TableHead scope="col">Statut</TableHead>
                <TableHead scope="col">Démarrée</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {donnees.lignes.map((x) => (
                <TableRow key={x.id} className="align-top">
                  <TableCell className="align-top whitespace-normal">
                    <Membre x={x} />
                  </TableCell>
                  <TableCell className="align-top whitespace-normal">
                    <EtapeAtteinte x={x} />
                  </TableCell>
                  <TableCell className="align-top whitespace-normal">
                    <StatutExecution statut={x.statut} />
                  </TableCell>
                  <TableCell className="align-top">
                    <span className="donnee text-ink-2">{quandParis(x.createdAt)}</span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        {donnees.pages > 1 ? (
          <Pagination
            aria-label="Pages des exécutions"
            page={page}
            pageCount={donnees.pages}
            onPageChange={(p) => {
              if (!enCours) setPage(p);
            }}
            className="justify-between gap-3"
          >
            <PaginationPrevious className="rounded-md">
              <ChevronLeft strokeWidth={1.75} aria-hidden="true" />
              Plus récentes
            </PaginationPrevious>
            <span className="texte-meta text-ink-3">
              Page <span className="donnee">{donnees.page}</span> sur <span className="donnee">{donnees.pages}</span>
            </span>
            <PaginationNext className="rounded-md">
              Plus anciennes
              <ChevronRight strokeWidth={1.75} aria-hidden="true" />
            </PaginationNext>
          </Pagination>
        ) : null}
      </div>
    );
  }

  return (
    <div className="@container mx-auto grid w-full max-w-page-fiche content-start gap-4 p-4 sm:p-5">
      {compteurs.total ? filtres : null}
      {corps}
    </div>
  );
}

type Ligne = ExecutionsWorkflow["lignes"][number];

function Membre({ x }: { x: Ligne }) {
  return (
    <div className="grid min-w-0 gap-0.5">
      <Link
        href={`/admin/eleves/${x.user.id}`}
        className="relative truncate font-medium text-ink hover:underline hover:decoration-primary/35 hover:underline-offset-3 pointer-coarse:-my-3 pointer-coarse:py-3"
      >
        {x.user.name}
      </Link>
      <span className="texte-meta truncate text-ink-3">{x.user.email}</span>
    </div>
  );
}

function EtapeAtteinte({ x }: { x: Ligne }) {
  const attente = x.statut === "EN_ATTENTE" ? (x.attenteJusquA ?? x.reprendreLe) : null;
  return (
    <div className="grid min-w-0 gap-0.5 text-sm">
      <span className="text-ink-2">{x.etapeResume ? emailInsecable(x.etapeResume) : "Pas encore commencée"}</span>
      {x.derniereErreur && x.statut !== "TERMINEE" ? <span className="texte-meta text-error">{emailInsecable(x.derniereErreur)}</span> : null}
      {attente ? (
        <span className="texte-meta text-ink-3">
          Reprise le <span className="donnee">{quandParis(attente)}</span>
          {x.essais ? `, nouvel essai (${x.essais} échec${x.essais > 1 ? "s" : ""} jusqu’ici)` : ""}
        </span>
      ) : null}
    </div>
  );
}

function StatutExecution({ statut }: { statut: string }) {
  const s = STATUT[statut] ?? { ton: "neutre" as const, libelle: statut };
  return (
    <span className="grid justify-items-start gap-0.5">
      <Etat ton={s.ton}>{s.libelle}</Etat>
      {s.detail ? <span className="texte-meta pl-[15px] text-ink-3">{s.detail}</span> : null}
    </span>
  );
}
