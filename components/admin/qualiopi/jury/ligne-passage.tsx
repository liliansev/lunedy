"use client";

import { CalendarClock, CalendarX, Check, ClipboardCheck, MoreHorizontal, RotateCcw, Send, Trash2, UserX, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, startTransition, useId, useOptimistic, useState, useTransition } from "react";
import { toast } from "@ui-sdk/react/toast";
import { convoquerAction, modifierPassageAction } from "@/app/(admin)/admin/jury/actions";
import type { ModificationPassage } from "@/app/(admin)/admin/jury/schemas";
import { Button } from "@/components/admin/controles";
import type { CibleJures } from "@/components/admin/qualiopi/jury/affecter-jures";
import { ERREUR_RESEAU, type PassageVue } from "@/components/admin/qualiopi/jury/onglet-jury";
import { Etat, type TonEtat } from "@/components/etat";
import { Checkbox } from "@/components/ui/checkbox";
import { Menu, MenuContent, MenuItem, MenuItemIcon, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { TableCell, TableRow } from "@/components/ui/table";
import { deNom, EMAIL, FINE, INSECABLE } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Une ligne du planning d'une épreuve, comme la feuille de logistique de l'organisme : horaire, candidat, jurés,
// statut, invitation, livrable, score, décision, et le menu des gestes (horaire, report, absence, convocation, jurés,
// grille, retrait). Deux formes du même contenu : une rangée de tableau (conteneur large) et une ligne qui s'ouvre (téléphone).
// Les fenêtres (horaire, retrait) vivent une seule fois dans le planning (`ouvrir`).

export type FenetrePassage = { type: "horaire" | "retirer"; passage: PassageVue };

type Proprietes = {
  passage: PassageVue;
  epreuveId: string;
  ouvrir: (f: FenetrePassage) => void;
  affecterJures: (cible: CibleJures) => void;
};

// Statut lisible : la grille signée l'emporte, puis la notation en cours, puis le statut du planning
function statutLisible(p: PassageVue): { ton: TonEtat; texte: string; detail?: string } {
  if (p.fige) {
    const signees = p.jures.filter((j) => j.signe).length;
    if (signees < p.jures.length)
      return { ton: "attention", texte: "Grille signée", detail: `par ${signees} juré${signees > 1 ? "s" : ""} sur ${p.jures.length}` };
    return { ton: "succes", texte: "Grille signée", detail: p.figeLe ?? undefined };
  }
  if (p.statut === "ABSENT") return { ton: "neutre", texte: "Absent" };
  if (p.notesSaisies) return { ton: "attention", texte: "Notation en cours" };
  if (p.statut === "PASSE") return { ton: "neutre", texte: "Passé", detail: "à noter" };
  if (p.statut === "REPORTE") return { ton: "attention", texte: "Reporté", detail: p.debut ? undefined : "date à fixer" };
  if (p.statut === "A_PLANIFIER") return { ton: "attention", texte: "À planifier" };
  return { ton: "creux", texte: p.reporteDepuis ? "Décalé" : "Planifié" };
}

// Colonne « Invitation » du tableur : la convocation du candidat
function invitationLisible(p: PassageVue): { ton: TonEtat; texte: string; detail?: string } | null {
  if (p.invitation) return { ton: "succes", texte: "Envoyée", detail: p.invitation };
  if (p.fige || p.statut === "ABSENT" || p.statut === "PASSE" || !p.debut || p.abandon) return null;
  if (!p.aVenir) return { ton: "neutre", texte: "Non envoyée" };
  if (p.fictif) return { ton: "neutre", texte: "Adresse fictive" };
  if (p.reporteDepuis) return { ton: "attention", texte: "À renvoyer" };
  return { ton: "creux", texte: "À envoyer" };
}

const Tiret = () => <span className="sr-only">Aucun</span>;

function Horaire({ p }: { p: PassageVue }) {
  if (!p.debut || !p.fin) return <span className="texte-meta text-ink-3">Sans horaire</span>;
  return (
    <span className="whitespace-nowrap text-sm text-ink">
      <span className="donnee">{p.debut}</span> à{INSECABLE}
      <span className="donnee">{p.fin}</span>
    </span>
  );
}

function Candidat({ p }: { p: PassageVue }) {
  return (
    <span className="grid min-w-0 gap-0.5">
      <span className="truncate text-sm font-medium text-ink">{p.nom}</span>
      {p.abandon ? <span className="texte-meta text-warn-text">A abandonné la formation</span> : null}
      {p.reporteDepuis ? <span className="texte-meta text-pretty text-ink-3">Prévu d’abord le {p.reporteDepuis}</span> : null}
    </span>
  );
}

function Jures({ p }: { p: PassageVue }) {
  if (!p.jures.length) return <Etat ton="attention">Aucun juré</Etat>;
  return (
    <span className="flex min-w-0 flex-wrap gap-x-2 gap-y-0.5 text-sm text-ink-2">
      {p.jures.map((j, i) => (
        <span key={j.userId} className="inline-flex min-w-0 items-center gap-1">
          <span className="truncate">{j.nom}</span>
          {j.signe ? (
            <>
              <Check className="size-3.5 flex-none text-success-text" strokeWidth={2} aria-hidden="true" />
              <span className="sr-only">(a signé)</span>
            </>
          ) : null}
          {i < p.jures.length - 1 ? (
            <span className="-ml-1" aria-hidden="true">
              ,
            </span>
          ) : null}
        </span>
      ))}
    </span>
  );
}

// Dans le tableau, le détail d'un état (« le 19 nov. », « 4/4 compétences ») passe sous le mot quand la colonne manque
// de place : sinon, une épreuve jugée (jurés, grille signée, décision) dépasse la carte à 1440 px et rogne le menu.
const ETAT_REPLIABLE = "flex-wrap gap-y-0.5";

function Statut({ p }: { p: PassageVue }) {
  const s = statutLisible(p);
  return (
    <Etat ton={s.ton} detail={s.detail} className={ETAT_REPLIABLE}>
      {s.texte}
    </Etat>
  );
}

function Invitation({ p }: { p: PassageVue }) {
  const i = invitationLisible(p);
  return i ? (
    <Etat ton={i.ton} detail={i.detail} className={ETAT_REPLIABLE}>
      {i.texte}
    </Etat>
  ) : (
    <Tiret />
  );
}

function Score({ p }: { p: PassageVue }) {
  return p.resultat ? <span className="donnee text-ink">{p.resultat.score}</span> : <Tiret />;
}

function Decision({ p }: { p: PassageVue }) {
  if (!p.resultat) return <Tiret />;
  return (
    <Etat ton={p.resultat.decision === "VALIDE" ? "succes" : "attention"} detail={`${p.resultat.competences} compétences`} className={ETAT_REPLIABLE}>
      {p.resultat.decision === "VALIDE" ? "Validé" : "Non validé"}
    </Etat>
  );
}

// Case « Livrable reçu » : cochée tout de suite (optimiste), revient si le serveur refuse
function Livrable({ p }: { p: PassageVue }) {
  const router = useRouter();
  const [recu, setRecu] = useOptimistic(p.livrable);

  function basculer(valeur: boolean) {
    startTransition(async () => {
      setRecu(valeur);
      try {
        const r = await modifierPassageAction({ action: "livrable", id: p.id, recu: valeur } satisfies ModificationPassage);
        if (!r.ok) return void toast.error(r.erreur);
        router.refresh();
      } catch (e) {
        console.error(e);
        toast.error(ERREUR_RESEAU);
      }
    });
  }

  return (
    <label className={cn("inline-flex items-center gap-2 text-sm text-ink-2", p.fige ? "cursor-default" : "cursor-pointer")}>
      <Checkbox checked={recu} disabled={p.fige} onCheckedChange={(v) => basculer(v === true)} aria-label={`Livrable ${deNom(p.nom)} reçu`} />
      <span className="texte-meta text-ink-3" aria-hidden="true">
        {recu ? (p.livrableLe ?? "Reçu") : "Non reçu"}
      </span>
    </label>
  );
}

function MenuPassage({ passage: p, ouvrir, affecterJures }: Proprietes) {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  const ouvert = !p.fige;
  const convocable = ouvert && p.statut === "PLANIFIE" && p.aVenir && !p.abandon;

  function agir(m: ModificationPassage, succes: string) {
    demarrer(async () => {
      try {
        const r = await modifierPassageAction(m);
        if (!r.ok) return void toast.error(r.erreur);
        toast.success(succes);
        router.refresh();
      } catch (e) {
        console.error(e);
        toast.error(ERREUR_RESEAU);
      }
    });
  }

  function convoquer() {
    demarrer(async () => {
      try {
        const r = await convoquerAction({ passageId: p.id });
        if (!r.ok) return void toast.error(r.erreur);
        toast.success(r.envoye ? `Convocation envoyée à ${r.email}.` : `Convocation écrite dans la console du serveur (envoi non configuré).`);
        router.refresh();
      } catch (e) {
        console.error(e);
        toast.error(ERREUR_RESEAU);
      }
    });
  }

  return (
    <Menu>
      <MenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions pour le passage ${deNom(p.nom)}`} aria-busy={enCours || undefined} />}>
        <MoreHorizontal strokeWidth={1.75} aria-hidden="true" />
      </MenuTrigger>
      <MenuContent align="end" className="w-72">
        <MenuItem render={<Link href={`/admin/jury/passages/${p.id}`} />}>
          <MenuItemIcon>
            <ClipboardCheck strokeWidth={1.75} aria-hidden="true" />
          </MenuItemIcon>
          Voir la grille
        </MenuItem>
        {ouvert ? (
          <>
            <MenuItem onSelect={() => ouvrir({ type: "horaire", passage: p })}>
              <MenuItemIcon>
                <CalendarClock strokeWidth={1.75} aria-hidden="true" />
              </MenuItemIcon>
              {p.debut ? "Changer l’horaire" : "Donner un horaire"}
            </MenuItem>
            {p.debut ? (
              <MenuItem onSelect={() => agir({ action: "reporter", id: p.id }, `Passage ${deNom(p.nom)} reporté, date à fixer.`)}>
                <MenuItemIcon>
                  <CalendarX strokeWidth={1.75} aria-hidden="true" />
                </MenuItemIcon>
                Reporter à une date à fixer
              </MenuItem>
            ) : null}
            <MenuItem onSelect={() => affecterJures({ type: "passages", passageIds: [p.id], libelle: p.nom })}>
              <MenuItemIcon>
                <Users strokeWidth={1.75} aria-hidden="true" />
              </MenuItemIcon>
              Jurés du passage
            </MenuItem>
          </>
        ) : null}
        {convocable ? (
          <MenuItem onSelect={convoquer} disabled={p.fictif}>
            <MenuItemIcon>
              <Send strokeWidth={1.75} aria-hidden="true" />
            </MenuItemIcon>
            {p.fictif ? `Adresse fictive${FINE}: pas d’${EMAIL}` : p.invitation ? "Renvoyer la convocation" : "Convoquer"}
          </MenuItem>
        ) : null}
        {ouvert && p.debut ? (
          <>
            <MenuSeparator />
            {p.statut !== "ABSENT" ? (
              <MenuItem onSelect={() => agir({ action: "statut", id: p.id, statut: "ABSENT" }, `Absence ${deNom(p.nom)} notée.`)}>
                <MenuItemIcon>
                  <UserX strokeWidth={1.75} aria-hidden="true" />
                </MenuItemIcon>
                Marquer absent
              </MenuItem>
            ) : null}
            {p.statut === "PLANIFIE" && !p.aVenir ? (
              <MenuItem onSelect={() => agir({ action: "statut", id: p.id, statut: "PASSE" }, `Passage ${deNom(p.nom)} noté passé.`)}>
                <MenuItemIcon>
                  <Check strokeWidth={1.75} aria-hidden="true" />
                </MenuItemIcon>
                Marquer passé
              </MenuItem>
            ) : null}
            {p.statut === "ABSENT" || p.statut === "PASSE" ? (
              <MenuItem onSelect={() => agir({ action: "statut", id: p.id, statut: "PLANIFIE" }, `Passage ${deNom(p.nom)} remis au planning.`)}>
                <MenuItemIcon>
                  <RotateCcw strokeWidth={1.75} aria-hidden="true" />
                </MenuItemIcon>
                Remettre planifié
              </MenuItem>
            ) : null}
          </>
        ) : null}
        {ouvert ? (
          <>
            <MenuSeparator />
            <MenuItem destructive onSelect={() => ouvrir({ type: "retirer", passage: p })}>
              <MenuItemIcon>
                <Trash2 strokeWidth={1.75} aria-hidden="true" />
              </MenuItemIcon>
              Retirer de l’épreuve
            </MenuItem>
          </>
        ) : null}
      </MenuContent>
    </Menu>
  );
}

// Rangée du tableau (conteneur large)
export function LignePassage(props: Proprietes) {
  const p = props.passage;
  return (
    <TableRow className={cn(p.abandon && "opacity-80")}>
      <TableCell className="px-4 py-3 align-top">
        <Horaire p={p} />
      </TableCell>
      <TableCell className="max-w-[220px] py-3 align-top">
        <Candidat p={p} />
      </TableCell>
      <TableCell className="max-w-[220px] py-3 align-top">
        <Jures p={p} />
      </TableCell>
      <TableCell className="py-3 align-top">
        <Statut p={p} />
      </TableCell>
      <TableCell className="py-3 align-top">
        <Invitation p={p} />
      </TableCell>
      <TableCell className="py-3 align-top">
        <Livrable p={p} />
      </TableCell>
      <TableCell className="py-3 text-right align-top">
        <Score p={p} />
      </TableCell>
      <TableCell className="py-3 align-top">
        <Decision p={p} />
      </TableCell>
      <TableCell className="px-2 py-2 text-right align-top">
        <MenuPassage {...props} />
      </TableCell>
    </TableRow>
  );
}

// Ligne du téléphone (conteneur étroit) : heure, nom et un seul état ; le reste s'ouvre au toucher
export function LigneCompacte({ juresAPart, ...props }: Proprietes & { juresAPart: boolean }) {
  const p = props.passage;
  const [ouverte, setOuverte] = useState(false);
  const id = useId();
  const s = statutLisible(p);
  const aConvoquer = invitationLisible(p)?.texte.startsWith("À ") && s.ton === "creux";
  const sansJure = !p.jures.length && !p.fige && p.statut !== "ABSENT";
  const detail = p.resultat ? `${p.resultat.score}, ${p.resultat.decision === "VALIDE" ? "validé" : "non validé"}` : aConvoquer ? "à convoquer" : s.detail;
  const ligne = (libelle: string, contenu: ReactNode) => (
    <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-start gap-2">
      <dt className="texte-meta pt-0.5 text-ink-3">{libelle}</dt>
      <dd className="min-w-0">{contenu}</dd>
    </div>
  );
  return (
    <li className="border-t border-line first:border-t-0">
      <div className="flex items-center gap-1 pr-2.5">
        <button
          type="button"
          aria-expanded={ouverte}
          aria-controls={id}
          onClick={() => setOuverte((o) => !o)}
          className="anneau-dedans grid min-h-15 min-w-0 flex-1 grid-cols-[2.75rem_minmax(0,1fr)] items-center gap-x-2 py-2 pl-4 text-left transition-colors hover:bg-hover"
        >
          <span className="donnee text-sm text-ink-2">
            {p.debut ?? (
              <>
                <CalendarClock className="size-4 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
                <span className="sr-only">Sans horaire</span>
              </>
            )}
          </span>
          <span className="grid min-w-0 gap-0.5 @min-[560px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] @min-[560px]:items-center @min-[560px]:gap-4">
            <span className="truncate text-sm font-medium text-ink">{p.nom}</span>
            <span className="grid min-w-0 gap-0.5">
              <Etat ton={p.resultat ? (p.resultat.decision === "VALIDE" ? "succes" : "attention") : s.ton} detail={detail}>
                {s.texte}
              </Etat>
              {sansJure ? (
                <span className="texte-meta text-warn-text">Aucun juré</span>
              ) : juresAPart ? (
                <span className="texte-meta truncate text-ink-3">{p.jures.map((j) => j.nom).join(", ")}</span>
              ) : null}
              {p.abandon ? <span className="texte-meta text-warn-text">A abandonné la formation</span> : null}
            </span>
          </span>
        </button>
        <MenuPassage {...props} />
      </div>
      <dl id={id} hidden={!ouverte} className="grid gap-1.5 px-4 pt-1 pb-3.5 [&[hidden]]:hidden">
        {ligne("Horaire", <Horaire p={p} />)}
        {p.reporteDepuis ? ligne("Prévu d’abord", <span className="texte-meta text-ink-2">{p.reporteDepuis}</span>) : null}
        {ligne("Jurés", <Jures p={p} />)}
        {ligne("Convocation", <Invitation p={p} />)}
        {ligne("Livrable", <Livrable p={p} />)}
        {p.resultat ? ligne("Compétences", <span className="texte-meta text-ink-2">{p.resultat.competences} validées</span>) : null}
      </dl>
    </li>
  );
}
