"use client";

import { MonitorPlay, MoreHorizontal, PenLine, Plus, QrCode, Signature, Trash2, UserX } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "@ui-sdk/react/toast";
import { enregistrerCreneau, lienDuCreneau, noterAbsencesCreneau, signerCreneauFormateur, supprimerCreneau } from "@/app/(admin)/admin/sessions/actions";
import { Button } from "@/components/admin/controles";
import { CellulePresence } from "@/components/admin/qualiopi/sessions/cellule-presence";
import { FormulaireCreneauDialog, type LiveChoix } from "@/components/admin/qualiopi/sessions/creneau-dialog";
import { FenetreAbsences } from "@/components/admin/qualiopi/sessions/fenetre-absences";
import { FenetreQr } from "@/components/admin/qualiopi/sessions/fenetre-qr";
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
import type { EtatAbsence, FormateurCreneau } from "@/lib/qualiopi/emargement-regles";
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
  // Signatures des formateurs, avec leur date ; ceux qui n'ont pas signé ; plus aucune signature attendue
  formateurs: { id: string; nom: string; le: string }[];
  formateursRestants: FormateurCreneau[];
  formateursComplet: boolean;
  // Le créneau a commencé : la signature du formateur est attendue (bouton « Signer » sur la ligne)
  commence: boolean;
  // « Signature ouverte de 8:45 à 12:30 », sous le QR code
  ouverture: string;
  signatures: number;
  nonAttendus: string[];
  absences: Record<string, { etat: EtatAbsence; motif: string }>;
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
                        {formaterNombre(c.signatures)}/{formaterNombre(attendusDe(c, stagiaires))}
                      </span>{" "}
                      {attendusDe(c, stagiaires) > 1 ? "stagiaires ont signé" : "stagiaire a signé"}
                    </span>
                    {c.formateurs.map((f) => (
                      <Etat key={f.id} ton="succes" detail={f.le}>
                        Signé par {f.nom}
                      </Etat>
                    ))}
                    {c.formateursComplet ? null : <Etat ton="creux">{c.commence ? attenteFormateurs(c) : "À venir"}</Etat>}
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
                  stagiaires={stagiaires}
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

// Stagiaires attendus sur un créneau (entrés après ou sortis avant : non), et ceux qui ont signé quand même
const attendusDe = (c: CreneauLigne, stagiaires: StagiaireEmargement[]) => stagiaires.filter((s) => s.signatures[c.id] || !c.nonAttendus.includes(s.id)).length;

// « Attend Lucie Morel » quand les noms sont connus et que chacun doit signer
const attenteFormateurs = (c: CreneauLigne) =>
  c.formateurs.length && c.formateursRestants.length ? `Attend ${c.formateursRestants.map((f) => f.nom).join(", ")}` : "Formateur pas encore signé";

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
  const cellule = (s: StagiaireEmargement, c: CreneauLigne) => (
    <CellulePresence heure={s.signatures[c.id]} absence={c.absences[s.id]?.etat} attendu={!c.nonAttendus.includes(s.id)} />
  );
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
                    {formaterNombre(Object.keys(s.signatures).length)}/
                    {formaterNombre(creneaux.filter((c) => s.signatures[c.id] || !c.nonAttendus.includes(s.id)).length)}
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
                {formaterNombre(c.signatures)}/{formaterNombre(attendusDe(c, stagiaires))}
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
  stagiaires,
  lives,
  formateurs,
  formateurParDefaut,
}: {
  sessionId: string;
  creneau: CreneauLigne;
  stagiaires: StagiaireEmargement[];
  lives: LiveChoix[];
  formateurs: PersonneChoix[];
  formateurParDefaut: string;
}) {
  const router = useRouter();
  const [modifier, setModifier] = useState(false);
  const [signer, setSigner] = useState(false);
  const [absences, setAbsences] = useState(false);
  const [qr, setQr] = useState(false);
  const [supprimer, setSupprimer] = useState(false);
  const [enCours, demarrer] = useTransition();
  const titre = `${creneau.jour}, ${creneau.plage}`;
  const sansSignature = stagiaires.filter((s) => !s.signatures[creneau.id] && !creneau.nonAttendus.includes(s.id));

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
      {creneau.formateursComplet || !creneau.commence ? null : (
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
          <MenuItem onSelect={() => setQr(true)}>
            <MenuItemIcon>
              <QrCode strokeWidth={1.75} aria-hidden="true" />
            </MenuItemIcon>
            QR code de signature
          </MenuItem>
          {sansSignature.length ? (
            <MenuItem onSelect={() => setAbsences(true)}>
              <MenuItemIcon>
                <UserX strokeWidth={1.75} aria-hidden="true" />
              </MenuItemIcon>
              Noter les absences
            </MenuItem>
          ) : null}
          {creneau.commence && !creneau.formateursComplet ? null : (
            <MenuItem onSelect={() => setSigner(true)}>
              <MenuItemIcon>
                <Signature strokeWidth={1.75} aria-hidden="true" />
              </MenuItemIcon>
              {creneau.formateurs.length ? "Ajouter une signature de formateur" : "Signer en tant que formateur"}
            </MenuItem>
          )}
          <MenuSeparator />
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
              stagiaires={stagiaires.map((s) => ({ id: s.id, nom: s.nom }))}
              enregistrer={enregistrerCreneau}
              valeurs={creneau.valeurs}
              signatures={creneau.signatures}
              formateurASigne={creneau.formateurs.length > 0}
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
              nomParDefaut={creneau.formateurs.length ? "" : formateurParDefaut}
              formateurs={creneau.formateursRestants}
              envoyer={(nom, trace, formateurId) => signerCreneauFormateur({ creneauId: creneau.id, formateurId, nom, trace })}
              fermer={() => {
                setSigner(false);
                router.refresh();
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={absences} onOpenChange={setAbsences}>
        <DialogContent>
          {absences ? (
            <FenetreAbsences
              titre={titre}
              stagiaires={sansSignature}
              absences={creneau.absences}
              envoyer={(saisies) => noterAbsencesCreneau({ sessionId, creneauId: creneau.id, saisies })}
              fermer={() => {
                setAbsences(false);
                router.refresh();
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog
        open={qr}
        onOpenChange={(o) => {
          setQr(o);
          // Des stagiaires ont pu signer pendant que le code était affiché
          if (!o) router.refresh();
        }}
      >
        <DialogContent>
          {qr ? <FenetreQr titre={titre} ouverture={creneau.ouverture} charger={() => lienDuCreneau({ sessionId, creneauId: creneau.id })} /> : null}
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
              {creneau.signatures || creneau.formateurs.length
                ? `Il a déjà été signé par ${[
                    creneau.signatures ? `${formaterNombre(creneau.signatures)}${INSECABLE}stagiaire${creneau.signatures > 1 ? "s" : ""}` : null,
                    ...creneau.formateurs.map((f) => f.nom),
                  ]
                    .filter(Boolean)
                    .join(", ")}${FINE}: ces signatures sont des preuves de présence et partent avec lui, sans retour possible.`
                : "Personne ne l’a encore signé."}
            </AlertDialogDescription>
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="ghost" />} disabled={enCours}>
              Annuler
            </AlertDialogClose>
            <Button variant="destructive" chargement={enCours} onClick={confirmerSuppression}>
              <Trash2 strokeWidth={1.75} aria-hidden="true" />
              {creneau.signatures || creneau.formateurs.length ? "Supprimer avec les signatures" : "Supprimer le créneau"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
