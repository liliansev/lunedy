"use client";

import { ChevronRight, MoreHorizontal, PenLine, Plus, QrCode, Signature, UserX } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { enregistrerCreneauFormateur, lienSeance, noterAbsencesSeance, signerCreneau, supprimerCreneauFormateur } from "@/app/(formateur)/formateur/actions";
import { Button } from "@/components/admin/controles";
import { CellulePresence } from "@/components/admin/qualiopi/sessions/cellule-presence";
import { FormulaireCreneauDialog } from "@/components/admin/qualiopi/sessions/creneau-dialog";
import { FenetreAbsences } from "@/components/admin/qualiopi/sessions/fenetre-absences";
import { FenetreQr } from "@/components/admin/qualiopi/sessions/fenetre-qr";
import { LigneCreneau, ListeCreneaux, type MomentCreneau, PLACE_MENU, PLACE_SIGNER } from "@/components/admin/qualiopi/sessions/ligne-creneau";
import type { SalleLigne } from "@/components/admin/qualiopi/sessions/reunions-creneau";
import type { FormulaireCreneau } from "@/components/admin/qualiopi/sessions/schemas";
import type { PersonneChoix } from "@/components/admin/qualiopi/sessions/selecteur-formateurs";
import { SignatureFormateur } from "@/components/admin/qualiopi/sessions/signature-formateur";
import { EtatVide } from "@/components/etat-vide";
import { cardVariants } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Menu, MenuContent, MenuItem, MenuItemIcon, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import type { EtatAbsence } from "@/lib/qualiopi/emargement-regles";
import { cn } from "@/lib/utils";

// Créneau tel que l'écrit le serveur (heure de Paris) pour l'espace formateur
export type CreneauFormateurLigne = {
  id: string;
  jour: string;
  plage: string;
  intitule: string | null;
  live: string | null;
  etat: "signe" | "a_signer" | "a_venir" | "manque";
  // La fenêtre de signature s'est ouverte ; elle est ouverte et la personne connectée n'a pas encore signé
  ouvert: boolean;
  peutSigner: boolean;
  // Signatures des formateurs, avec leur date, et noms encore attendus
  formateurs: { id: string; nom: string; le: string }[];
  restants: string[];
  // Ouverture de la signature (« 9:15 »), pour un créneau à venir
  ouvre: string;
  // « Signature ouverte de 8:45 à 12:30 », sous le QR code
  ouverture: string;
  nonAttendus: string[];
  absences: Record<string, { etat: EtatAbsence; motif: string }>;
  signatures: number;
  // Le créneau revient au compte connecté : il peut le signer
  aMoi: boolean;
  moment: MomentCreneau;
  // Heure où la signature se ferme, tant qu'elle est ouverte
  ferme: string | null;
  salles: SalleLigne[];
  alertes: string[];
  valeurs: FormulaireCreneau;
};
export type StagiaireEmargementFormateur = { id: string; nom: string; actif: boolean; signatures: Record<string, string> };

// Émargement d'une session vu par un formateur : chaque créneau, qui a signé, et la signature du formateur au nom de son
// compte quand la fenêtre de l'organisme est ouverte, comme pour les stagiaires ; le QR code et les absences du créneau.
// `organise` : un formateur référent ajoute, modifie et supprime aussi les créneaux, répartit les formateurs et règle les
// salles ; un intervenant les lit. Qui a signé : dès 640 px, la grille créneaux ×
// stagiaires sous la liste ; en dessous, dans chaque créneau, une liste dépliable (la liste puis une grille par créneau
// répétait chaque créneau deux fois au téléphone).
export function EmargementFormateur({
  sessionId,
  nom,
  organise,
  ouvrir,
  formateurs,
  jourParDefaut,
  creneaux,
  stagiaires,
}: {
  sessionId: string;
  nom: string;
  organise: boolean;
  // Créneau dont la feuille de signature s'ouvre à l'arrivée (« Signer l'émargement » de l'accueil, `?signer=`)
  ouvrir?: string;
  formateurs: PersonneChoix[];
  jourParDefaut: string;
  creneaux: CreneauFormateurLigne[];
  stagiaires: StagiaireEmargementFormateur[];
}) {
  const router = useRouter();
  const [fenetre, setFenetre] = useState<{ type: "signer" | "qr" | "absences"; creneau: CreneauFormateurLigne } | null>(() => {
    const creneau = creneaux.find((c) => c.id === ouvrir && c.peutSigner);
    return creneau ? { type: "signer", creneau } : null;
  });
  const sansSignature = (c: CreneauFormateurLigne) => stagiaires.filter((s) => !s.signatures[c.id] && !c.nonAttendus.includes(s.id));
  const attendus = (c: CreneauFormateurLigne) => stagiaires.filter((s) => s.signatures[c.id] || !c.nonAttendus.includes(s.id)).length;
  // Des stagiaires ont pu signer pendant que la fenêtre était ouverte
  const fermer = () => {
    setFenetre(null);
    const adresse = new URL(window.location.href);
    if (adresse.searchParams.has("signer")) {
      adresse.searchParams.delete("signer");
      window.history.replaceState(null, "", `${adresse.pathname}${adresse.search}`);
    }
    router.refresh();
  };
  const titre = fenetre ? `${fenetre.creneau.jour}, ${fenetre.creneau.plage}` : "";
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
      {creneaux.length ? (
        <ListeCreneaux
          creneaux={creneaux}
          aSigner={(c) => c.etat === "a_signer"}
          ligne={(c) => (
            <LigneCreneau
              jour={c.jour}
              debut={c.valeurs.debut}
              fin={c.valeurs.fin}
              intitule={c.intitule}
              live={c.live}
              moment={c.moment}
              ferme={c.ferme}
              animateurs={[...c.formateurs, ...c.restants.map((nomRestant) => ({ id: nomRestant, nom: nomRestant, le: null }))]}
              signatures={c.signatures}
              attendus={attendus(c)}
              salles={c.salles}
              alertes={c.alertes}
              onModifier={organise ? () => setEdite(c) : undefined}
              actions={
                <>
                  {c.peutSigner || c.moment === "en_cours" ? (
                    <span className={cn(PLACE_SIGNER, "avec-qr")}>
                      <Button
                        size="sm"
                        variant="outline"
                        className="relative cible-tactile"
                        onClick={() => setFenetre({ type: "qr", creneau: c })}
                        aria-label={`QR code de signature du créneau du ${c.jour}, ${c.plage}`}
                      >
                        <QrCode strokeWidth={1.75} aria-hidden="true" />
                        <span className="@max-[759px]:group-has-[[data-salles]]/creneau:hidden">QR code</span>
                      </Button>
                      {c.peutSigner ? (
                        <Button
                          size="sm"
                          className="relative cible-tactile"
                          variant={c.etat === "a_signer" ? undefined : "outline"}
                          onClick={() => setFenetre({ type: "signer", creneau: c })}
                          aria-label={`Signer le créneau du ${c.jour}, ${c.plage}`}
                        >
                          <Signature strokeWidth={1.75} aria-hidden="true" />
                          Signer
                        </Button>
                      ) : null}
                    </span>
                  ) : null}
                  <Menu>
                    <MenuTrigger
                      render={<Button variant="ghost" size="icon-sm" className={PLACE_MENU} aria-label={`Actions pour le créneau du ${c.jour}, ${c.plage}`} />}
                    >
                      <MoreHorizontal strokeWidth={1.75} aria-hidden="true" />
                    </MenuTrigger>
                    <MenuContent align="end" className="w-60">
                      <MenuItem onSelect={() => setFenetre({ type: "qr", creneau: c })}>
                        <MenuItemIcon>
                          <QrCode strokeWidth={1.75} aria-hidden="true" />
                        </MenuItemIcon>
                        QR code de signature
                      </MenuItem>
                      {sansSignature(c).length ? (
                        <MenuItem onSelect={() => setFenetre({ type: "absences", creneau: c })}>
                          <MenuItemIcon>
                            <UserX strokeWidth={1.75} aria-hidden="true" />
                          </MenuItemIcon>
                          Noter les absences
                        </MenuItem>
                      ) : null}
                      {organise ? (
                        <>
                          <MenuSeparator />
                          <MenuItem onSelect={() => setEdite(c)}>
                            <MenuItemIcon>
                              <PenLine strokeWidth={1.75} aria-hidden="true" />
                            </MenuItemIcon>
                            Modifier
                          </MenuItem>
                        </>
                      ) : null}
                    </MenuContent>
                  </Menu>
                </>
              }
            >
              {stagiaires.length && c.ouvert ? (
                <details className="group/signes mt-3 @min-[640px]:hidden">
                  <summary className="anneau-dedans -mx-2 inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-md px-2 text-sm font-medium text-ink-2 hover:text-ink [&::-webkit-details-marker]:hidden">
                    <ChevronRight className="size-4 transition-transform duration-150 group-open/signes:rotate-90" strokeWidth={1.75} aria-hidden="true" />
                    Qui a signé
                  </summary>
                  <ul className="mt-1 grid rounded-lg border border-line" aria-label={`Signatures du ${c.jour}, ${c.plage}`}>
                    {stagiaires.map((st) => (
                      <li key={st.id} className="flex items-center justify-between gap-3 border-t border-line px-3 py-2.5 first:border-t-0">
                        <span className="min-w-0 truncate text-sm">{st.nom}</span>
                        <Cellule stagiaire={st} creneau={c} />
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </LigneCreneau>
          )}
        />
      ) : (
        <section aria-label="Créneaux" className={cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong")}>
          <EtatVide Icone={Signature} titre="Aucun créneau à émarger" className="py-8">
            {organise ? "Ajoutez le premier créneau" : "L’organisme les ajoute à la session"}
          </EtatVide>
        </section>
      )}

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
              existants={creneaux}
              signatures={edite === "nouveau" ? 0 : edite.signatures}
              formateurASigne={edite !== "nouveau" && edite.formateurs.length > 0}
              horairesFiges={edite !== "nouveau" && (edite.signatures > 0 || edite.formateurs.length > 0)}
              enregistrer={enregistrerCreneauFormateur}
              supprimer={
                edite !== "nouveau" && !edite.signatures && !edite.formateurs.length
                  ? () => supprimerCreneauFormateur({ sessionId, creneauId: edite.id })
                  : undefined
              }
              fermer={() => setEdite(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={fenetre !== null} onOpenChange={(o) => (o ? null : fermer())}>
        <DialogContent>
          {fenetre?.type === "qr" ? (
            <FenetreQr titre={titre} ouverture={fenetre.creneau.ouverture} charger={() => lienSeance({ sessionId, creneauId: fenetre.creneau.id })} />
          ) : null}
          {fenetre?.type === "absences" ? (
            <FenetreAbsences
              titre={titre}
              stagiaires={sansSignature(fenetre.creneau)}
              absences={fenetre.creneau.absences}
              envoyer={(saisies) => noterAbsencesSeance({ sessionId, creneauId: fenetre.creneau.id, saisies })}
              fermer={fermer}
            />
          ) : null}
          {fenetre?.type === "signer" ? (
            <SignatureFormateur
              titre={titre}
              nomParDefaut={nom}
              nomFixe
              envoyer={(_nom, trace) => signerCreneau({ sessionId, creneauId: fenetre.creneau.id, trace })}
              fermer={fermer}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

function Cellule({ stagiaire, creneau }: { stagiaire: StagiaireEmargementFormateur; creneau: CreneauFormateurLigne }) {
  return (
    <CellulePresence
      heure={stagiaire.signatures[creneau.id]}
      absence={creneau.absences[stagiaire.id]?.etat}
      attendu={!creneau.nonAttendus.includes(stagiaire.id)}
      aVenir={creneau.moment === "a_venir"}
    />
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
                    <Cellule stagiaire={s} creneau={c} />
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
