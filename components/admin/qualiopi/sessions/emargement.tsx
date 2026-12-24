"use client";

import { Check, MonitorPlay, MoreHorizontal, PenLine, Plus, Signature, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "@ui-sdk/react/toast";
import { enregistrerCreneau, signerCreneauFormateur, supprimerCreneau } from "@/app/(admin)/admin/sessions/actions";
import { Button } from "@/components/admin/controles";
import { FormulaireCreneauDialog, type LiveChoix } from "@/components/admin/qualiopi/sessions/creneau-dialog";
import { ReunionsCreneau, type SalleLigne } from "@/components/admin/qualiopi/sessions/reunions-creneau";
import type { PersonneChoix } from "@/components/admin/qualiopi/sessions/selecteur-formateurs";
import { SignatureFormateur } from "@/components/admin/qualiopi/sessions/signature-formateur";
import type { FormulaireCreneau } from "@/components/admin/qualiopi/sessions/schemas";
import { EtatVide } from "@/components/etat-vide";
import { Etat } from "@/components/etat";
import {
  AlertDialog,
  AlertDialogBody,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cardVariants } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Menu, MenuContent, MenuItem, MenuItemIcon, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { Table, TableBody, TableHead, TableHeader, TableRow, TableCell } from "@/components/ui/table";
import { FINE, formaterNombre, INSECABLE, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";

const ERREUR_RESEAU = "L’action n’a pas abouti. Vérifiez votre connexion puis réessayez.";

export type CreneauLigne = {
  id: string;
  // Textes déjà écrits par le serveur (heure de Paris)
  jour: string;
  plage: string;
  intitule: string | null;
  live: string | null;
  formateurNom: string | null;
  formateurSigneLe: string | null;
  // Le créneau a commencé : la signature du formateur est attendue (bouton « Signer » sur la ligne)
  commence: boolean;
  signatures: number;
  // Formateurs affectés (vide : tous ceux de la session), salles, et ce qui est à revoir, déjà écrit
  animateurs: string[];
  salles: SalleLigne[];
  alertes: string[];
  valeurs: FormulaireCreneau;
};
export type StagiaireEmargement = { id: string; nom: string; actif: boolean; signatures: Record<string, string> };

export function Emargement({
  sessionId,
  creneaux,
  stagiaires,
  lives,
  formateurs,
  formateurParDefaut,
  jourParDefaut,
}: {
  sessionId: string;
  creneaux: CreneauLigne[];
  stagiaires: StagiaireEmargement[];
  lives: LiveChoix[];
  formateurs: PersonneChoix[];
  formateurParDefaut: string;
  jourParDefaut: string;
}) {
  const [nouveau, setNouveau] = useState(false);
  const inscrits = stagiaires.filter((s) => s.actif).map((s) => ({ id: s.id, nom: s.nom }));
  return (
    <>
      <div className="flex flex-wrap items-center justify-end gap-3">
        <Button variant="outline" onClick={() => setNouveau(true)}>
          <Plus strokeWidth={1.75} aria-hidden="true" />
          Nouveau créneau
        </Button>
      </div>
      <Dialog open={nouveau} onOpenChange={setNouveau}>
        <DialogContent>
          {nouveau ? (
            <FormulaireCreneauDialog
              sessionId={sessionId}
              lives={lives}
              formateurs={formateurs}
              stagiaires={inscrits}
              enregistrer={enregistrerCreneau}
              valeurs={{ jour: jourParDefaut, debut: "09:00", fin: "12:30", intitule: "", evenementId: "", formateursIds: [], salles: [] }}
              fermer={() => setNouveau(false)}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <section aria-label="Créneaux" className={cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong")}>
        {creneaux.length ? (
          <ul>
            {creneaux.map((c) => (
              <li key={c.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 border-t border-line px-ligne py-3.5 first:border-t-0">
                <div className="grid min-w-0 gap-1">
                  <span className="text-sm font-semibold text-ink">
                    {/* Espace insécable avant le point médian : une ligne ne commence pas par « · ». Sous 640 px, l'intitulé
                        a sa ligne, sans point : à la suite, il laissait le point en fin ou en début de ligne selon sa longueur. */}
                    {c.jour}
                    {INSECABLE}· <Plage creneau={c} />
                    {c.intitule ? (
                      <span className="block font-normal text-ink-2 @min-[640px]:inline">
                        <span className="hidden @min-[640px]:inline">{INSECABLE}· </span>
                        {typographie(c.intitule)}
                      </span>
                    ) : null}
                  </span>
                  <span className="texte-meta flex flex-wrap items-center gap-x-3.5 gap-y-1 text-ink-3">
                    <span>
                      <span className="donnee text-ink-2">
                        {formaterNombre(c.signatures)}/{formaterNombre(stagiaires.length)}
                      </span>{" "}
                      {stagiaires.length > 1 ? "stagiaires ont signé" : "stagiaire a signé"}
                    </span>
                    {c.formateurSigneLe ? (
                      <Etat ton="succes" detail={c.formateurSigneLe}>
                        {c.formateurNom ? `Signé par ${c.formateurNom}` : "Signé par le formateur"}
                      </Etat>
                    ) : (
                      <Etat ton="creux">{c.commence ? "Formateur pas encore signé" : "À venir"}</Etat>
                    )}
                    {c.live ? (
                      <span className="inline-flex min-w-0 items-center gap-1.5">
                        <MonitorPlay className="size-3.5 flex-none" strokeWidth={1.75} aria-hidden="true" />
                        <span className="min-w-0 truncate">{typographie(c.live)}</span>
                      </span>
                    ) : null}
                  </span>
                  <ReunionsCreneau animateurs={c.animateurs} salles={c.salles} alertes={c.alertes} />
                </div>
                <ActionsCreneau
                  sessionId={sessionId}
                  creneau={c}
                  lives={lives}
                  formateurs={formateurs}
                  stagiaires={inscrits}
                  formateurParDefaut={formateurParDefaut}
                />
              </li>
            ))}
          </ul>
        ) : (
          <EtatVide Icone={Signature} titre="Aucun créneau à émarger" className="py-8">
            Demi-journée ou classe virtuelle
          </EtatVide>
        )}
      </section>

      {creneaux.length && stagiaires.length ? <Grille creneaux={creneaux} stagiaires={stagiaires} /> : null}
    </>
  );
}

// « 15:00 à 17:00 » : les heures en mono, le mot en Inter (le texte entier reste `plage`, pour les libellés)
function Plage({ creneau }: { creneau: CreneauLigne }) {
  return (
    <span className="whitespace-nowrap">
      <span className="donnee">{creneau.valeurs.debut}</span> à{INSECABLE}
      <span className="donnee">{creneau.valeurs.fin}</span>
    </span>
  );
}

// Grille créneaux × stagiaires : signé (heure de signature) ou non. Tableau dès 640 px, une liste par créneau en dessous.
function Grille({ creneaux, stagiaires }: { creneaux: CreneauLigne[]; stagiaires: StagiaireEmargement[] }) {
  const cellule = (s: StagiaireEmargement, c: CreneauLigne) => {
    const heure = s.signatures[c.id];
    return heure ? (
      <span className="inline-flex items-center gap-1 text-success-text">
        <Check className="size-3.5" strokeWidth={2} aria-hidden="true" />
        <span className="donnee text-xs">{heure}</span>
        <span className="sr-only">signé</span>
      </span>
    ) : (
      <span className="texte-meta text-ink-3">
        <span aria-hidden="true">·</span>
        <span className="sr-only">pas signé</span>
      </span>
    );
  };
  return (
    <section aria-label="Grille d’émargement" className={cn(cardVariants({ variant: "cadre" }), "overflow-hidden dark:border-line-strong")}>
      <div className="hidden @min-[640px]:block">
        <Table etiquette="Grille d’émargement" className="w-auto min-w-full">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead scope="col" className="sticky left-0 z-[1] w-[220px] min-w-[180px] px-4">
                Stagiaire
              </TableHead>
              {creneaux.map((c) => (
                <TableHead key={c.id} scope="col" className="h-auto px-2 py-2 text-center normal-case">
                  <span className="block text-xs font-medium text-ink-2">{c.jour}</span>
                  <span className="block text-xs font-normal text-ink-3">
                    <Plage creneau={c} />
                  </span>
                </TableHead>
              ))}
              <TableHead scope="col" className="px-4 text-right">
                Signés
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {stagiaires.map((s) => (
              <TableRow key={s.id} className="group">
                <TableCell className="sticky left-0 z-[1] max-w-[220px] truncate bg-surface px-4 py-2.5 text-sm font-medium group-hover:bg-hover">
                  {s.nom}
                </TableCell>
                {creneaux.map((c) => (
                  <TableCell key={c.id} className="px-2 py-2.5 text-center">
                    {cellule(s, c)}
                  </TableCell>
                ))}
                <TableCell className="px-4 text-right">
                  <span className="donnee text-ink-2">
                    {formaterNombre(Object.keys(s.signatures).length)}/{formaterNombre(creneaux.length)}
                  </span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ul className="grid @min-[640px]:hidden" aria-label="Signatures, par créneau">
        {creneaux.map((c) => (
          <li key={c.id} className="grid border-b border-line last:border-b-0">
            <div className="flex items-center justify-between gap-3 bg-surface-2 px-4 py-2.5">
              <span className="text-xs font-medium text-ink-2">
                {c.jour} · <Plage creneau={c} />
              </span>
              <span className="donnee text-xs text-ink-2">
                {formaterNombre(c.signatures)}/{formaterNombre(stagiaires.length)}
              </span>
            </div>
            <ul className="grid">
              {stagiaires.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 border-t border-line px-4 py-2.5">
                  <span className="min-w-0 truncate text-sm">{s.nom}</span>
                  {cellule(s, c)}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ActionsCreneau({
  sessionId,
  creneau,
  lives,
  formateurs,
  stagiaires,
  formateurParDefaut,
}: {
  sessionId: string;
  creneau: CreneauLigne;
  lives: LiveChoix[];
  formateurs: PersonneChoix[];
  stagiaires: PersonneChoix[];
  formateurParDefaut: string;
}) {
  const router = useRouter();
  const [modifier, setModifier] = useState(false);
  const [signer, setSigner] = useState(false);
  const [supprimer, setSupprimer] = useState(false);
  const [enCours, demarrer] = useTransition();
  const titre = `${creneau.jour}, ${creneau.plage}`;

  function confirmerSuppression() {
    demarrer(async () => {
      try {
        const r = await supprimerCreneau({ id: creneau.id });
        if (!r.ok) return void toast.error(r.erreur);
        setSupprimer(false);
        toast("Créneau supprimé.");
        router.refresh();
      } catch (e) {
        console.error(e);
        toast.error(ERREUR_RESEAU);
      }
    });
  }

  return (
    <div className="flex items-center gap-1.5">
      {creneau.formateurSigneLe || !creneau.commence ? null : (
        <Button variant="outline" size="sm" onClick={() => setSigner(true)} aria-label={`Signer le créneau du ${titre} en tant que formateur`}>
          <Signature strokeWidth={1.75} aria-hidden="true" />
          Signer
        </Button>
      )}
      <Menu>
        <MenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions pour le créneau du ${titre}`} />}>
          <MoreHorizontal strokeWidth={1.75} aria-hidden="true" />
        </MenuTrigger>
        <MenuContent align="end" className="w-64">
          {creneau.formateurSigneLe || creneau.commence ? null : (
            <MenuItem onSelect={() => setSigner(true)}>
              <MenuItemIcon>
                <Signature strokeWidth={1.75} aria-hidden="true" />
              </MenuItemIcon>
              Signer en tant que formateur
            </MenuItem>
          )}
          <MenuItem onSelect={() => setModifier(true)}>
            <MenuItemIcon>
              <PenLine strokeWidth={1.75} aria-hidden="true" />
            </MenuItemIcon>
            Modifier
          </MenuItem>
          <MenuSeparator />
          <MenuItem destructive onSelect={() => setSupprimer(true)}>
            <MenuItemIcon>
              <Trash2 strokeWidth={1.75} aria-hidden="true" />
            </MenuItemIcon>
            Supprimer
          </MenuItem>
        </MenuContent>
      </Menu>

      <Dialog open={modifier} onOpenChange={setModifier}>
        <DialogContent>
          {modifier ? (
            <FormulaireCreneauDialog
              id={creneau.id}
              sessionId={sessionId}
              lives={lives}
              formateurs={formateurs}
              stagiaires={stagiaires}
              enregistrer={enregistrerCreneau}
              valeurs={creneau.valeurs}
              signatures={creneau.signatures}
              formateurASigne={creneau.formateurSigneLe !== null}
              fermer={() => setModifier(false)}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={signer} onOpenChange={setSigner}>
        <DialogContent>
          {signer ? (
            <SignatureFormateur
              titre={titre}
              nomParDefaut={creneau.formateurNom ?? formateurParDefaut}
              envoyer={(nom, trace) => signerCreneauFormateur({ creneauId: creneau.id, nom, trace })}
              fermer={() => {
                setSigner(false);
                router.refresh();
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={supprimer}
        onOpenChange={(o, details) => {
          if (enCours) return details.cancel();
          setSupprimer(o);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia>
              <Trash2 strokeWidth={1.75} aria-hidden="true" />
            </AlertDialogMedia>
            <AlertDialogTitle>
              Supprimer le créneau du {titre}
              {FINE}?
            </AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>
              {creneau.signatures || creneau.formateurSigneLe
                ? `Il a déjà été signé par ${[
                    creneau.signatures ? `${formaterNombre(creneau.signatures)}${INSECABLE}stagiaire${creneau.signatures > 1 ? "s" : ""}` : null,
                    creneau.formateurSigneLe ? "le formateur" : null,
                  ]
                    .filter(Boolean)
                    .join(" et ")}${FINE}: ces signatures sont des preuves de présence et partent avec lui, sans retour possible.`
                : "Personne ne l’a encore signé."}
            </AlertDialogDescription>
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="ghost" />} disabled={enCours}>
              Annuler
            </AlertDialogClose>
            <Button variant="destructive" chargement={enCours} onClick={confirmerSuppression}>
              <Trash2 strokeWidth={1.75} aria-hidden="true" />
              {creneau.signatures ? "Supprimer avec les signatures" : "Supprimer le créneau"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
