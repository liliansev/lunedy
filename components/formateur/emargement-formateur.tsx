"use client";

import { Check, ChevronRight, MonitorPlay, PenLine, Plus, Signature } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { enregistrerCreneauFormateur, signerCreneau, supprimerCreneauFormateur } from "@/app/(formateur)/formateur/actions";
import { Button } from "@/components/admin/controles";
import { FormulaireCreneauDialog } from "@/components/admin/qualiopi/sessions/creneau-dialog";
import { ReunionsCreneau, type SalleLigne } from "@/components/admin/qualiopi/sessions/reunions-creneau";
import type { FormulaireCreneau } from "@/components/admin/qualiopi/sessions/schemas";
import type { PersonneChoix } from "@/components/admin/qualiopi/sessions/selecteur-formateurs";
import { SignatureFormateur } from "@/components/admin/qualiopi/sessions/signature-formateur";
import { Etat } from "@/components/etat";
import { EtatVide } from "@/components/etat-vide";
import { cardVariants } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formaterNombre, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Créneau tel que l'écrit le serveur (heure de Paris) pour l'espace formateur
export type CreneauFormateurLigne = {
  id: string;
  jour: string;
  plage: string;
  intitule: string | null;
  live: string | null;
  etat: "signe" | "a_signer" | "a_venir" | "manque";
  // « Signé par Hélène Martin », et sa date
  signature: { qui: string; le: string } | null;
  // Ouverture de la signature (« 9:15 »), pour un créneau à venir
  ouvre: string;
  signatures: number;
  // Le créneau revient au compte connecté : il peut le signer
  aMoi: boolean;
  // Formateurs affectés (vide : tous ceux de la session) et salles, liens toujours ouverts
  animateurs: string[];
  salles: SalleLigne[];
  alertes: string[];
  valeurs: FormulaireCreneau;
};
export type StagiaireEmargementFormateur = { id: string; nom: string; actif: boolean; signatures: Record<string, string> };

// Émargement d'une session vu par un formateur : chaque créneau, qui a signé, et la signature du formateur au nom de son
// compte quand la fenêtre est ouverte (15 minutes avant le début, jusqu'à 30 minutes après la fin, comme les stagiaires).
// `organise` : un formateur référent ajoute, modifie et supprime aussi les créneaux, répartit les formateurs et règle les
// salles ; un intervenant les lit. Qui a signé : dès 640 px, la grille créneaux ×
// stagiaires sous la liste ; en dessous, dans chaque créneau, une liste dépliable (la liste puis une grille par créneau
// répétait chaque créneau deux fois au téléphone).
export function EmargementFormateur({
  sessionId,
  nom,
  organise,
  formateurs,
  jourParDefaut,
  creneaux,
  stagiaires,
}: {
  sessionId: string;
  nom: string;
  organise: boolean;
  formateurs: PersonneChoix[];
  jourParDefaut: string;
  creneaux: CreneauFormateurLigne[];
  stagiaires: StagiaireEmargementFormateur[];
}) {
  const router = useRouter();
  const [aSigner, setASigner] = useState<CreneauFormateurLigne | null>(null);
  // Créneau ouvert dans la fenêtre : un existant, ou « nouveau »
  const [edite, setEdite] = useState<CreneauFormateurLigne | "nouveau" | null>(null);
  const inscrits = stagiaires.filter((s) => s.actif).map((s) => ({ id: s.id, nom: s.nom }));

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="texte-meta text-ink-3">Vous signez ici les créneaux que vous animez</p>
        {organise ? (
          <Button variant="outline" onClick={() => setEdite("nouveau")}>
            <Plus strokeWidth={1.75} aria-hidden="true" />
            Nouveau créneau
          </Button>
        ) : null}
      </div>
      <section aria-label="Créneaux" className={cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong")}>
        {creneaux.length ? (
          <ul>
            {creneaux.map((c) => (
              <li
                key={c.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-2 border-t border-line px-ligne py-3.5 first:border-t-0 max-[480px]:grid-cols-1"
              >
                <div className="grid min-w-0 gap-1">
                  <span className="text-sm font-semibold text-ink">
                    <span className="donnee">{c.jour}</span> · <span className="donnee">{c.plage}</span>
                    {c.intitule ? <span className="font-normal text-ink-2"> · {typographie(c.intitule)}</span> : null}
                  </span>
                  <span className="texte-meta flex flex-wrap items-center gap-x-3.5 gap-y-1 text-ink-3">
                    <span>
                      <span className="donnee text-ink-2">
                        {formaterNombre(c.signatures)}/{formaterNombre(stagiaires.length)}
                      </span>{" "}
                      {stagiaires.length > 1 ? "stagiaires ont signé" : "stagiaire a signé"}
                    </span>
                    {c.signature ? (
                      <Etat ton="succes" detail={c.signature.le}>
                        {c.signature.qui}
                      </Etat>
                    ) : c.etat === "a_signer" ? (
                      <Etat ton={c.aMoi ? "attention" : "creux"}>{c.aMoi ? "À signer maintenant" : "Signature en attente"}</Etat>
                    ) : c.etat === "a_venir" ? (
                      <Etat ton="creux" detail={`dès ${c.ouvre}`}>
                        Signature pas encore ouverte
                      </Etat>
                    ) : (
                      // Même ton que la liste des sessions : un manque passé, que l'administration régularise
                      <Etat ton="creux">Non signé par le formateur</Etat>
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
                {organise || (c.aMoi && c.etat === "a_signer") ? (
                  <div className="flex items-center gap-1.5">
                    {c.aMoi && c.etat === "a_signer" ? (
                      <Button size="sm" onClick={() => setASigner(c)} aria-label={`Signer le créneau du ${c.jour}, ${c.plage}`}>
                        <Signature strokeWidth={1.75} aria-hidden="true" />
                        Signer
                      </Button>
                    ) : null}
                    {organise ? (
                      <Button variant="outline" size="sm" onClick={() => setEdite(c)} aria-label={`Modifier le créneau du ${c.jour}, ${c.plage}`}>
                        <PenLine strokeWidth={1.75} aria-hidden="true" />
                        Modifier
                      </Button>
                    ) : null}
                  </div>
                ) : null}
                {stagiaires.length && c.etat !== "a_venir" ? (
                  <details className="group/signes col-span-full @min-[640px]:hidden">
                    <summary className="anneau-dedans -mx-2 inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-md px-2 text-sm font-medium text-ink-2 hover:text-ink [&::-webkit-details-marker]:hidden">
                      <ChevronRight className="size-4 transition-transform duration-150 group-open/signes:rotate-90" strokeWidth={1.75} aria-hidden="true" />
                      Qui a signé
                    </summary>
                    <ul className="mt-1 grid rounded-lg border border-line" aria-label={`Signatures du ${c.jour}, ${c.plage}`}>
                      {stagiaires.map((st) => (
                        <li key={st.id} className="flex items-center justify-between gap-3 border-t border-line px-3 py-2.5 first:border-t-0">
                          <span className="min-w-0 truncate text-sm">{st.nom}</span>
                          <CelluleSignature heure={st.signatures[c.id]} />
                        </li>
                      ))}
                    </ul>
                  </details>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <EtatVide Icone={Signature} titre="Aucun créneau à émarger" className="py-8">
            {organise ? "Ajoutez le premier créneau" : "L’organisme les ajoute à la session"}
          </EtatVide>
        )}
      </section>

      {creneaux.length && stagiaires.length ? <Grille creneaux={creneaux} stagiaires={stagiaires} /> : null}

      <Dialog open={edite !== null} onOpenChange={(o) => (o ? null : setEdite(null))}>
        <DialogContent>
          {edite ? (
            <FormulaireCreneauDialog
              id={edite === "nouveau" ? undefined : edite.id}
              sessionId={sessionId}
              formateurs={formateurs}
              stagiaires={inscrits}
              valeurs={
                edite === "nouveau"
                  ? { jour: jourParDefaut, debut: "09:00", fin: "12:30", intitule: "", evenementId: "", formateursIds: [], salles: [] }
                  : edite.valeurs
              }
              signatures={edite === "nouveau" ? 0 : edite.signatures}
              formateurASigne={edite !== "nouveau" && edite.signature !== null}
              horairesFiges={edite !== "nouveau" && (edite.signatures > 0 || edite.signature !== null)}
              enregistrer={enregistrerCreneauFormateur}
              supprimer={
                edite !== "nouveau" && !edite.signatures && !edite.signature ? () => supprimerCreneauFormateur({ sessionId, creneauId: edite.id }) : undefined
              }
              fermer={() => setEdite(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={aSigner !== null} onOpenChange={(o) => (o ? null : setASigner(null))}>
        <DialogContent>
          {aSigner ? (
            <SignatureFormateur
              titre={`${aSigner.jour}, ${aSigner.plage}`}
              nomParDefaut={nom}
              nomFixe
              envoyer={(_nom, trace) => signerCreneau({ sessionId, creneauId: aSigner.id, trace })}
              fermer={() => {
                setASigner(null);
                router.refresh();
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

// Signé (heure de signature) ou non, dans la grille et dans la liste d'un créneau
function CelluleSignature({ heure }: { heure: string | undefined }) {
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
}

// Grille créneaux × stagiaires, en lecture, dès 640 px (en dessous, la liste dépliable de chaque créneau)
function Grille({ creneaux, stagiaires }: { creneaux: CreneauFormateurLigne[]; stagiaires: StagiaireEmargementFormateur[] }) {
  return (
    <section
      aria-label="Grille d’émargement"
      className={cn(cardVariants({ variant: "cadre" }), "hidden overflow-hidden dark:border-line-strong @min-[640px]:block")}
    >
      <div className="overflow-x-auto">
        <Table etiquette="Grille d’émargement" className="w-auto min-w-full">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead scope="col" className="sticky left-0 z-[1] w-[220px] min-w-[180px] px-4">
                Stagiaire
              </TableHead>
              {creneaux.map((c) => (
                <TableHead key={c.id} scope="col" className="h-auto px-2 py-2 text-center normal-case">
                  <span className="donnee block text-xs text-ink-2">{c.jour}</span>
                  <span className="donnee block text-xs text-ink-3">{c.plage}</span>
                </TableHead>
              ))}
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
                    <CelluleSignature heure={s.signatures[c.id]} />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
