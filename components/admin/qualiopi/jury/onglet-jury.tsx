"use client";

import { CalendarClock, ClipboardCheck, Download, Gavel, Mail, MoreHorizontal, PenLine, Plus, Send, Trash2, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "@ui-sdk/react/toast";
import {
  ajouterPassagesAction,
  contenuEpreuveAction,
  convoquerPassagesAction,
  inviterJuresAction,
  supprimerEpreuveAction,
} from "@/app/(admin)/admin/jury/actions";
import type { FormulaireEpreuve } from "@/app/(admin)/admin/jury/schemas";
import { Button, buttonVariants } from "@/components/admin/controles";
import { type CibleJures, FenetreJures } from "@/components/admin/qualiopi/jury/affecter-jures";
import { FormulaireEpreuveDialog } from "@/components/admin/qualiopi/jury/epreuve-formulaire";
import { PlanningPassages } from "@/components/admin/qualiopi/jury/planning-passages";
import { SerieCreneauxDialog } from "@/components/admin/qualiopi/jury/serie-creneaux";
import { Etat } from "@/components/etat";
import { EtatVide } from "@/components/etat-vide";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Menu, MenuContent, MenuItem, MenuItemIcon, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { EMAIL, FINE, formaterNombre, guillemets, INSECABLE, nomCite, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { LIBELLES_MODALITE_EPREUVE, type STATUTS_PASSAGE } from "@/lib/validations/jury";

// Onglet « Jury » d'une session (pack Qualiopi, épreuves de certification) : les épreuves de la session, chacune avec
// son planning comme la feuille de logistique de l'organisme (horaire, candidat, jurés, statut, invitation, livrable,
// score, décision). Tout est rendu par le serveur (app/(admin)/admin/sessions/[id]/page.tsx, textes déjà écrits en heure
// de Paris) ; chaque geste passe par app/(admin)/admin/jury/actions.ts puis relit la page (router.refresh).

export const ERREUR_RESEAU = "L’action n’a pas abouti. Vérifiez votre connexion puis réessayez.";

export type RoleCompte = "ADMIN" | "FORMATEUR" | "JURY" | "ELEVE";
export type StatutPassage = (typeof STATUTS_PASSAGE)[number];

export type JureVue = { userId: string; nom: string; role: RoleCompte; signe: boolean };

export type PassageVue = {
  id: string;
  nom: string;
  email: string;
  // Adresse en .invalid : aucun e-mail ne part
  fictif: boolean;
  abandon: boolean;
  rang: number;
  // Jour de Paris (« 2026-12-03 »), son libellé (« jeu. 3 déc. »), heures de Paris (« 09:00 »)
  jour: string | null;
  jourLibelle: string | null;
  debut: string | null;
  fin: string | null;
  statut: StatutPassage;
  // Premier horaire quand le passage a été décalé (« 3 déc. 2026 à 09:00 »)
  reporteDepuis: string | null;
  invitation: string | null;
  livrable: boolean;
  livrableLe: string | null;
  // Grille signée (gel) et sa date
  fige: boolean;
  figeLe: string | null;
  resultat: { score: string; competences: string; decision: "VALIDE" | "NON_VALIDE" } | null;
  candidatSigne: boolean;
  notesSaisies: number;
  // L'horaire est encore à venir (calculé par le serveur après connection())
  aVenir: boolean;
  jures: JureVue[];
};

export type EpreuveVue = {
  id: string;
  titre: string;
  grille: { id: string; titre: string; archivee: boolean; competences: number; criteres: number };
  modalite: "PRESENTIEL" | "VISIO";
  lieu: string | null;
  lienVisio: string | null;
  dureePresentationMin: number;
  dureeQuestionsMin: number;
  dureeCreneauMin: number;
  transitionMin: number;
  figee: boolean;
  passages: PassageVue[];
  // Inscrits de la session (sans les abandons) pas encore dans l'épreuve
  manquants: number;
  // Dernière invitation de chaque juré (« le 19 nov. »)
  invitations: Record<string, string>;
  valeurs: FormulaireEpreuve;
};

export type GrilleChoixVue = { id: string; titre: string; certification: string; competences: number; archivee: boolean };
export type JureChoixVue = { id: string; nom: string; email: string; role: "ADMIN" | "FORMATEUR" | "JURY" };

export const LIBELLE_ROLE: Record<RoleCompte, string> = { ADMIN: "Équipe", FORMATEUR: "Formateur", JURY: "Juré extérieur", ELEVE: "Sans rôle de juré" };

export const pluriel = (n: number, un: string, plusieurs: string) => `${formaterNombre(n)}${INSECABLE}${n > 1 ? plusieurs : un}`;

// Candidat qu'une convocation peut viser : planifié à venir, pas encore convoqué à cet horaire, adresse réelle
export const aConvoquer = (p: PassageVue) => p.statut === "PLANIFIE" && p.aVenir && !p.fige && !p.abandon && !p.fictif && !p.invitation;

// Passages que la génération en série peut planifier (même filtre que genererPlanning, lib/qualiopi/jury/epreuves.ts)
export const planifiable = (p: PassageVue, portee: "sans_horaire" | "tous") =>
  !p.fige && p.statut !== "PASSE" && p.statut !== "ABSENT" && !p.abandon && (portee === "tous" || p.debut === null);

export function OngletJury({
  sessionId,
  epreuves,
  grilles,
  jures,
  jourParDefaut,
}: {
  sessionId: string;
  epreuves: EpreuveVue[];
  grilles: GrilleChoixVue[];
  jures: JureChoixVue[];
  jourParDefaut: string;
}) {
  const [nouvelle, setNouvelle] = useState(false);
  const disponibles = grilles.filter((g) => !g.archivee);
  const valeursNouvelle: FormulaireEpreuve = {
    grilleId: disponibles.length === 1 ? disponibles[0]!.id : "",
    intitule: "",
    modalite: "PRESENTIEL",
    lieu: "",
    lienVisio: "",
    dureePresentationMin: 10,
    dureeQuestionsMin: 10,
  };

  return (
    <>
      {epreuves.length ? (
        <div className="flex flex-wrap items-center justify-end gap-3">
          <Button variant="outline" onClick={() => setNouvelle(true)} disabled={!disponibles.length}>
            <Plus strokeWidth={1.75} aria-hidden="true" />
            Nouvelle épreuve
          </Button>
        </div>
      ) : null}

      {!epreuves.length ? (
        <section aria-label="Épreuves de certification" className={cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong")}>
          {disponibles.length ? (
            <EtatVide
              Icone={Gavel}
              titre="Aucune épreuve de certification"
              className="py-8"
              action={
                <Button variant="outline" onClick={() => setNouvelle(true)}>
                  <Plus strokeWidth={1.75} aria-hidden="true" />
                  Nouvelle épreuve
                </Button>
              }
            >
              Passage des candidats devant un jury
            </EtatVide>
          ) : (
            <EtatVide
              Icone={ClipboardCheck}
              titre="Aucune grille d’évaluation"
              className="py-8"
              action={
                <Link href="/admin/grilles" className={buttonVariants({ variant: "outline" })}>
                  Créer une grille
                </Link>
              }
            >
              La grille vient avant l’épreuve
            </EtatVide>
          )}
        </section>
      ) : (
        epreuves.map((e) => <CarteEpreuve key={e.id} sessionId={sessionId} epreuve={e} grilles={grilles} jures={jures} jourParDefaut={jourParDefaut} />)
      )}

      <Dialog open={nouvelle} onOpenChange={setNouvelle}>
        <DialogContent>
          {nouvelle ? (
            <FormulaireEpreuveDialog sessionId={sessionId} grilles={disponibles} valeurs={valeursNouvelle} fermer={() => setNouvelle(false)} />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

type Fenetre = "modifier" | "supprimer" | "serie" | "convoquer" | "inviter" | null;

function CarteEpreuve({
  sessionId,
  epreuve: e,
  grilles,
  jures,
  jourParDefaut,
}: {
  sessionId: string;
  epreuve: EpreuveVue;
  grilles: GrilleChoixVue[];
  jures: JureChoixVue[];
  jourParDefaut: string;
}) {
  const router = useRouter();
  const [fenetre, setFenetre] = useState<Fenetre>(null);
  const [cibleJures, setCibleJures] = useState<CibleJures | null>(null);
  const [enCours, demarrer] = useTransition();
  const titreId = `epreuve-${e.id}`;
  const sansHoraire = e.passages.filter((p) => planifiable(p, "sans_horaire")).length;
  const aConvoquerIds = e.passages.filter(aConvoquer).map((p) => p.id);
  // Journées planifiées, dans l'ordre (affectation des jurés par jour)
  const jours = [...new Map(e.passages.flatMap((p) => (p.jour && p.jourLibelle ? [[p.jour, p.jourLibelle] as const] : []))).entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([jour, libelle]) => ({ jour, libelle }));
  // Grilles proposées à la modification : les disponibles, plus celle de l'épreuve si elle est archivée
  const grillesEpreuve = grilles.filter((g) => !g.archivee || g.id === e.grille.id);
  const fermer = () => setFenetre(null);

  function ajouterStagiaires() {
    demarrer(async () => {
      try {
        const r = await ajouterPassagesAction({ epreuveId: e.id });
        if (!r.ok) return void toast.error(r.erreur);
        const { ajoutes, abandons } = r.donnees;
        toast.success(
          ajoutes
            ? `${pluriel(ajoutes, "stagiaire ajouté", "stagiaires ajoutés")} à l’épreuve${abandons ? ` (${pluriel(abandons, "abandon laissé", "abandons laissés")} de côté)` : ""}.`
            : "Tous les stagiaires sont déjà dans l’épreuve.",
        );
        router.refresh();
      } catch (erreur) {
        console.error(erreur);
        toast.error(ERREUR_RESEAU);
      }
    });
  }

  return (
    <section aria-labelledby={titreId} className={cn(cardVariants({ variant: "cadre" }), "min-w-0 dark:border-line-strong")}>
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 border-b border-line px-ligne py-4">
        <div className="grid min-w-0 flex-[1_1_16rem] gap-1">
          <h2 id={titreId} className="titre-carte text-ink">
            {typographie(e.titre)}
          </h2>
          <p className="texte-meta flex flex-wrap items-center gap-x-3.5 gap-y-1 text-ink-3">
            {e.titre !== e.grille.titre ? <span className="min-w-0">Grille {guillemets(e.grille.titre)}</span> : null}
            <span className="min-w-0">
              {LIBELLES_MODALITE_EPREUVE[e.modalite]}
              {e.modalite === "PRESENTIEL" && e.lieu ? ` · ${typographie(e.lieu)}` : null}
              {e.modalite === "VISIO" && e.lienVisio ? ` · ${new URL(e.lienVisio).host}` : null}
            </span>
            <span>
              <span className="donnee text-ink-2">{e.dureePresentationMin}</span>
              {INSECABLE}min de présentation
              {e.dureeQuestionsMin ? (
                <>
                  , <span className="donnee text-ink-2">{e.dureeQuestionsMin}</span>
                  {INSECABLE}min de questions
                </>
              ) : null}
            </span>
            {e.grille.archivee ? <Etat ton="neutre">Grille archivée</Etat> : null}
            {e.figee ? <Etat ton="neutre">Grille figée</Etat> : null}
            {(e.modalite === "PRESENTIEL" && !e.lieu) || (e.modalite === "VISIO" && !e.lienVisio) ? (
              <Etat ton="attention">{e.modalite === "VISIO" ? "Lien de la visio à ajouter" : "Lieu à indiquer"}</Etat>
            ) : null}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {e.manquants ? (
            <Button variant="outline" size="sm" chargement={enCours} onClick={ajouterStagiaires}>
              <UserPlus strokeWidth={1.75} aria-hidden="true" />
              Ajouter les stagiaires
              <span className="donnee text-xs text-ink-3">{formaterNombre(e.manquants)}</span>
            </Button>
          ) : null}
          {sansHoraire ? (
            <Button variant="outline" size="sm" onClick={() => setFenetre("serie")}>
              <CalendarClock strokeWidth={1.75} aria-hidden="true" />
              Générer les horaires
            </Button>
          ) : null}
          <Menu>
            <MenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions pour l’épreuve ${guillemets(e.titre)}`} />}>
              <MoreHorizontal strokeWidth={1.75} aria-hidden="true" />
            </MenuTrigger>
            <MenuContent align="end" className="w-72">
              <MenuItem onSelect={() => setFenetre("modifier")}>
                <MenuItemIcon>
                  <PenLine strokeWidth={1.75} aria-hidden="true" />
                </MenuItemIcon>
                Modifier l’épreuve
              </MenuItem>
              {e.passages.length ? (
                <MenuItem onSelect={() => setFenetre("serie")}>
                  <MenuItemIcon>
                    <CalendarClock strokeWidth={1.75} aria-hidden="true" />
                  </MenuItemIcon>
                  Générer les horaires
                </MenuItem>
              ) : null}
              {jours.length ? (
                <MenuItem onSelect={() => setCibleJures({ type: "jour", jour: jours[0]!.jour })}>
                  <MenuItemIcon>
                    <Users strokeWidth={1.75} aria-hidden="true" />
                  </MenuItemIcon>
                  Affecter les jurés d’une journée
                </MenuItem>
              ) : null}
              <MenuSeparator />
              <MenuItem onSelect={() => setFenetre("convoquer")} disabled={!aConvoquerIds.length}>
                <MenuItemIcon>
                  <Send strokeWidth={1.75} aria-hidden="true" />
                </MenuItemIcon>
                Convoquer les candidats
                {aConvoquerIds.length ? <span className="donnee ml-auto pl-3 text-xs text-ink-3">{formaterNombre(aConvoquerIds.length)}</span> : null}
              </MenuItem>
              <MenuItem onSelect={() => setFenetre("inviter")} disabled={!e.passages.some((p) => p.jures.length)}>
                <MenuItemIcon>
                  <Mail strokeWidth={1.75} aria-hidden="true" />
                </MenuItemIcon>
                Inviter les jurés
              </MenuItem>
              <MenuItem render={<a href={`/api/qualiopi/epreuves/${e.id}/resultats`} download />} disabled={!e.passages.length}>
                <MenuItemIcon>
                  <Download strokeWidth={1.75} aria-hidden="true" />
                </MenuItemIcon>
                Exporter les résultats (CSV)
              </MenuItem>
              <MenuSeparator />
              <MenuItem destructive onSelect={() => setFenetre("supprimer")}>
                <MenuItemIcon>
                  <Trash2 strokeWidth={1.75} aria-hidden="true" />
                </MenuItemIcon>
                Supprimer l’épreuve
              </MenuItem>
            </MenuContent>
          </Menu>
        </div>
      </header>

      {e.passages.length ? (
        <PlanningPassages epreuve={e} affecterJures={setCibleJures} />
      ) : (
        <EtatVide
          Icone={Users}
          titre="Aucun candidat dans l’épreuve"
          className="py-8"
          action={
            e.manquants ? (
              <Button variant="outline" chargement={enCours} onClick={ajouterStagiaires}>
                <UserPlus strokeWidth={1.75} aria-hidden="true" />
                Ajouter les stagiaires
              </Button>
            ) : undefined
          }
        >
          {e.manquants ? "Les inscrits, sans les abandons" : "Inscrivez d’abord des stagiaires"}
        </EtatVide>
      )}

      <Dialog open={fenetre === "modifier"} onOpenChange={(o) => setFenetre(o ? "modifier" : null)}>
        <DialogContent>
          {fenetre === "modifier" ? (
            <FormulaireEpreuveDialog id={e.id} sessionId={sessionId} grilles={grillesEpreuve} valeurs={e.valeurs} figee={e.figee} fermer={fermer} />
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={fenetre === "serie"} onOpenChange={(o) => setFenetre(o ? "serie" : null)}>
        <DialogContent className="w-[min(640px,calc(100%-24px))]">
          {fenetre === "serie" ? <SerieCreneauxDialog epreuve={e} jourParDefaut={jours[0]?.jour ?? jourParDefaut} fermer={fermer} /> : null}
        </DialogContent>
      </Dialog>

      <Dialog open={cibleJures !== null} onOpenChange={(o) => (o ? null : setCibleJures(null))}>
        <DialogContent>
          {cibleJures ? <FenetreJures epreuve={e} cible={cibleJures} jours={jours} jures={jures} fermer={() => setCibleJures(null)} /> : null}
        </DialogContent>
      </Dialog>

      <ConfirmerConvocations epreuve={e} ids={aConvoquerIds} ouvert={fenetre === "convoquer"} fermer={fermer} />
      <Dialog open={fenetre === "inviter"} onOpenChange={(o) => setFenetre(o ? "inviter" : null)}>
        <DialogContent>{fenetre === "inviter" ? <InviterJures epreuve={e} fermer={fermer} /> : null}</DialogContent>
      </Dialog>
      <SupprimerEpreuve epreuve={e} ouvert={fenetre === "supprimer"} fermer={fermer} />
    </section>
  );
}

// Bilan d'un envoi en masse, en une phrase
export function phraseBilan(
  b: { envoyes: number; fictifs: number; deja: number; inaptes: number; echecs: number; plafond: number; simulation: boolean },
  quoi: string,
) {
  const parties = [
    b.envoyes ? `${pluriel(b.envoyes, `${quoi} envoyée`, `${quoi}s envoyées`)}${b.simulation ? " (écrites dans la console du serveur)" : ""}` : null,
    b.deja ? `${pluriel(b.deja, "déjà partie aujourd’hui", "déjà parties aujourd’hui")}` : null,
    b.fictifs ? `${pluriel(b.fictifs, "adresse fictive", "adresses fictives")}` : null,
    b.inaptes ? `${pluriel(b.inaptes, "à compléter d’abord", "à compléter d’abord")}` : null,
    b.echecs ? `${pluriel(b.echecs, "échec", "échecs")}` : null,
    b.plafond ? `${pluriel(b.plafond, "retenue par le plafond du jour", "retenues par le plafond du jour")}` : null,
  ].filter(Boolean);
  return parties.length ? `${parties.join(", ")}.` : `Aucune ${quoi} à envoyer.`;
}

function ConfirmerConvocations({ epreuve, ids, ouvert, fermer }: { epreuve: EpreuveVue; ids: string[]; ouvert: boolean; fermer: () => void }) {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  const lot = ids.slice(0, 40);

  function envoyer() {
    demarrer(async () => {
      try {
        const r = await convoquerPassagesAction({ epreuveId: epreuve.id, passageIds: lot });
        if (!r.ok) return void toast.error(r.erreur);
        fermer();
        const b = r.donnees;
        (b.echecs || b.plafond ? toast.error : toast.success)(phraseBilan(b, "convocation"));
        router.refresh();
      } catch (erreur) {
        console.error(erreur);
        toast.error(ERREUR_RESEAU);
      }
    });
  }

  return (
    <AlertDialog
      open={ouvert}
      onOpenChange={(o, details) => {
        if (enCours) return details.cancel();
        if (!o) fermer();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia>
            <Send strokeWidth={1.75} aria-hidden="true" />
          </AlertDialogMedia>
          <AlertDialogTitle>
            Convoquer {pluriel(lot.length, "candidat", "candidats")}
            {FINE}?
          </AlertDialogTitle>
        </AlertDialogHeader>
        <AlertDialogBody>
          <AlertDialogDescription>
            Chacun reçoit par {EMAIL} la date, l’heure, {epreuve.modalite === "VISIO" ? "le lien de la visio" : "le lieu"} et le déroulé de son passage. Ces{" "}
            {EMAIL}s comptent dans les envois facultatifs du jour.
          </AlertDialogDescription>
          {ids.length > lot.length ? (
            <Alert variant="attention">
              <AlertDescription>
                {pluriel(ids.length, "candidat attend", "candidats attendent")}
                {FINE}: les 40 premiers partent maintenant, relancez ensuite pour les suivants.
              </AlertDescription>
            </Alert>
          ) : null}
        </AlertDialogBody>
        <AlertDialogFooter>
          <AlertDialogClose render={<Button variant="ghost" />} disabled={enCours}>
            Annuler
          </AlertDialogClose>
          <Button chargement={enCours} onClick={envoyer}>
            <Send strokeWidth={1.75} aria-hidden="true" />
            Envoyer les convocations
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// Jurés de l'épreuve : leurs passages à venir, leur dernière invitation, un envoi par juré ou pour tous
function InviterJures({ epreuve: e, fermer }: { epreuve: EpreuveVue; fermer: () => void }) {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  const [encoursId, setEncoursId] = useState<string | null>(null);
  const parJure = new Map<string, { nom: string; aVenir: number; total: number }>();
  for (const p of e.passages)
    for (const j of p.jures) {
      const ligne = parJure.get(j.userId) ?? { nom: j.nom, aVenir: 0, total: 0 };
      ligne.total += 1;
      if (p.statut === "PLANIFIE" && p.aVenir && !p.fige && !p.abandon) ligne.aVenir += 1;
      parJure.set(j.userId, ligne);
    }
  const lignes = [...parJure.entries()].sort(([, a], [, b]) => a.nom.localeCompare(b.nom, "fr"));
  const invitables = lignes.filter(([, l]) => l.aVenir > 0).length;

  function inviter(userId?: string) {
    setEncoursId(userId ?? "tous");
    demarrer(async () => {
      try {
        const r = await inviterJuresAction({ epreuveId: e.id, userId });
        if (!r.ok) return void toast.error(r.erreur);
        if ("issue" in r.donnees) {
          const issue = r.donnees.issue;
          if (!issue.ok) return void toast.error(issue.erreur);
          toast.success(issue.envoye ? `Invitation envoyée à ${issue.email}.` : `Invitation écrite dans la console du serveur (envoi non configuré).`);
        } else {
          const b = r.donnees.bilan;
          (b.echecs || b.plafond ? toast.error : toast.success)(phraseBilan(b, "invitation"));
          fermer();
        }
        router.refresh();
      } catch (erreur) {
        console.error(erreur);
        toast.error(ERREUR_RESEAU);
      } finally {
        setEncoursId(null);
      }
    });
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Inviter les jurés</DialogTitle>
        <DialogDescription>Leurs passages à venir, jour par jour</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <ul className="grid divide-y divide-line rounded-md border border-line">
          {lignes.map(([userId, l]) => (
            <li key={userId} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-3 py-2.5">
              <span className="grid min-w-0 gap-0.5">
                <span className="truncate text-sm font-medium text-ink">{l.nom}</span>
                <span className="texte-meta text-ink-3">
                  {l.aVenir ? pluriel(l.aVenir, "passage à venir", "passages à venir") : "Aucun passage à venir"}
                  {e.invitations[userId] ? ` · invitation partie ${e.invitations[userId]}` : " · pas encore d’invitation"}
                </span>
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={!l.aVenir || (enCours && encoursId !== userId)}
                chargement={enCours && encoursId === userId}
                onClick={() => inviter(userId)}
                aria-label={`${e.invitations[userId] ? "Renvoyer l’invitation à" : "Inviter"} ${l.nom}`}
              >
                {e.invitations[userId] ? "Renvoyer" : "Inviter"}
              </Button>
            </li>
          ))}
        </ul>
        <p className="texte-meta text-ink-3">Un même planning ne part qu’une fois par jour. Les {EMAIL}s comptent dans les envois facultatifs du jour.</p>
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button variant="ghost" type="button" />} disabled={enCours}>
          Fermer
        </DialogClose>
        <Button disabled={!invitables || (enCours && encoursId !== "tous")} chargement={enCours && encoursId === "tous"} onClick={() => inviter()}>
          <Mail strokeWidth={1.75} aria-hidden="true" />
          {invitables > 1 ? `Inviter les ${formaterNombre(invitables)} jurés` : "Inviter le juré"}
        </Button>
      </DialogFooter>
    </>
  );
}

type ContenuEpreuve = { passages: number; planifies: number; notes: number; jures: number; figes: number };

function SupprimerEpreuve({ epreuve, ouvert, fermer }: { epreuve: EpreuveVue; ouvert: boolean; fermer: () => void }) {
  const router = useRouter();
  const [contenu, setContenu] = useState<ContenuEpreuve | null>(null);
  const [erreurContenu, setErreurContenu] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();

  // Ce qui part avec l'épreuve, lu à chaque ouverture (comme le retrait d'un stagiaire) ; effacé à la fermeture
  useEffect(() => {
    if (!ouvert) return;
    let actuel = true;
    contenuEpreuveAction({ id: epreuve.id })
      .then((r) => {
        if (!actuel) return;
        if (r.ok) setContenu(r.donnees);
        else setErreurContenu(r.erreur);
      })
      .catch((err: unknown) => {
        console.error(err);
        if (actuel) setErreurContenu("Le contenu de l’épreuve n’a pas pu être lu.");
      });
    return () => {
      actuel = false;
    };
  }, [ouvert, epreuve.id]);

  function clore() {
    setContenu(null);
    setErreurContenu(null);
    fermer();
  }

  function confirmer() {
    demarrer(async () => {
      try {
        const r = await supprimerEpreuveAction({ id: epreuve.id });
        if (!r.ok) return void toast.error(r.erreur);
        clore();
        toast(`Épreuve ${guillemets(epreuve.titre)} supprimée.`);
        router.refresh();
      } catch (err) {
        console.error(err);
        toast.error(ERREUR_RESEAU);
      }
    });
  }

  const pertes = contenu
    ? [
        contenu.passages ? pluriel(contenu.passages, "passage", "passages") : null,
        contenu.jures ? pluriel(contenu.jures, "désignation de juré", "désignations de jurés") : null,
        contenu.notes ? pluriel(contenu.notes, "note déjà posée", "notes déjà posées") : null,
      ].filter(Boolean)
    : [];

  return (
    <AlertDialog
      open={ouvert}
      onOpenChange={(o, details) => {
        if (enCours) return details.cancel();
        if (!o) clore();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia>
            <Trash2 strokeWidth={1.75} aria-hidden="true" />
          </AlertDialogMedia>
          <AlertDialogTitle>
            Supprimer {nomCite(epreuve.titre)}
            {FINE}?
          </AlertDialogTitle>
        </AlertDialogHeader>
        <AlertDialogBody>
          {contenu ? (
            contenu.figes ? (
              <Alert variant="attention">
                <AlertDescription>
                  {pluriel(contenu.figes, "grille est signée", "grilles sont signées")}
                  {FINE}: l’épreuve ne se supprime pas. Rouvrez d’abord ces grilles, ou gardez l’épreuve.
                </AlertDescription>
              </Alert>
            ) : (
              <AlertDialogDescription>
                {pertes.length
                  ? `Partent avec elle${FINE}: ${pertes.join(", ")}. Rien ne pourra être rétabli.`
                  : `Elle n’a aucun passage${FINE}: rien d’autre ne part avec elle.`}
              </AlertDialogDescription>
            )
          ) : null}
          {erreurContenu ? (
            <Alert variant="attention">
              <AlertDescription>{erreurContenu}</AlertDescription>
            </Alert>
          ) : null}
        </AlertDialogBody>
        <AlertDialogFooter>
          <AlertDialogClose render={<Button variant="ghost" />} disabled={enCours}>
            Annuler
          </AlertDialogClose>
          <Button variant="destructive" chargement={enCours || (!contenu && !erreurContenu)} disabled={Boolean(contenu?.figes)} onClick={confirmer}>
            <Trash2 strokeWidth={1.75} aria-hidden="true" />
            Supprimer l’épreuve
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
