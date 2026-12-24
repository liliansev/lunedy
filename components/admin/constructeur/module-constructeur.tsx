"use client";

import {
  ArrowDown,
  ArrowUp,
  CalendarClock,
  ChevronDown,
  CircleAlert,
  CircleDashed,
  CornerDownRight,
  EyeOff,
  GripVertical,
  ListVideo,
  Lock,
  Mail,
  MoreHorizontal,
  PanelRightOpen,
  PenLine,
  Plus,
  Send,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactElement, type ReactNode } from "react";
import { toast } from "@ui-sdk/react/toast";
import {
  ajouterLecon,
  changerStatutLecon,
  deplacerLecon,
  deplacerLeconVers,
  renommerLecon,
  reglerModuleOptionnel,
  renommerModule,
  supprimerLecon,
  supprimerModule,
  usageLecon,
  usageModule,
} from "@/app/(admin)/admin/formations/actions";
import { AutomatisationsLiees, phraseDesactivees, type UsageContenu, usageVide } from "@/components/admin/constructeur/automatisations-liees";
import { useEnregistrement } from "@/components/admin/constructeur/enregistrement";
import { useStatutOptimiste } from "@/components/admin/constructeur/entete-formation";
import { prete, useProgramme } from "@/components/admin/constructeur/liste-modules";
import { designationModule, titreNumerote } from "@/components/admin/constructeur/numero";
import { FenetreOuverture, libelleOuverture } from "@/components/admin/constructeur/ouverture-module";
import { TitreSurPlace } from "@/components/admin/constructeur/titre-sur-place";
import { TitreEmoji } from "@/components/titre-emoji";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ICONE_TYPE, LIBELLE_TYPE } from "@/components/lecon/types-lecon";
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
import { Badge } from "@/components/ui/badge";
import { cardVariants } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/admin/controles";
import { AccordionHeader, AccordionItem, AccordionPanel, AccordionTrigger } from "@/components/ui/accordion";
import { Menu, MenuContent, MenuItem, MenuItemIcon, MenuSeparator, MenuShortcut, MenuTrigger } from "@/components/ui/menu";
import { SortableList, SortableListHandle, SortableListItem } from "@/components/ui/sortable-list";
import { Spinner } from "@/components/ui/spinner";
import { toastAnnulable } from "@/components/ui/toast";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { StatutPublication, TypeLecon } from "@/generated/prisma/enums";
import { formaterMinutes } from "@/lib/duree";
import { identifiantCourt } from "@/lib/identifiant";
import { enMinuscule, FINE, formaterNombre, guillemets } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import type { Chapitre } from "@/lib/validations/chapitres";
import { TITRE_PAR_TYPE, TYPES_LECON } from "@/lib/validations/formation";

export type LeconConstructeur = {
  id: string;
  slug: string;
  titre: string;
  type: TypeLecon;
  statut: StatutPublication;
  dureeSecondes: number | null;
  videoCle: string | null;
  vimeoId: string | null;
  // Ce qui empêche de publier (vidéo, questions, étapes), en quelques mots
  aFaire: string | null;
  suivie: boolean;
  // Chapitres de la vidéo (leçon vidéo seulement, sinon null)
  chapitres: Chapitre[] | null;
  // Contenu d'une leçon prête (« Prête », « Markdown · 99 mots », « 4 questions · seuil 70 % »), durée écrite et en secondes
  detail?: string;
  duree?: string | null;
  secondes?: number | null;
};
// `ouverture` : ouverture différée (tant de jours après le début de l'accès, ou date fixe), vide = dès l'accès.
// `messageFin` : e-mail envoyé à l'élève qui termine le module (Markdown), vide = aucun.
// `optionnel` : module bonus que l'élève peut passer, hors du total de la formation (lib/lecons-comptees.ts).
export type ModuleConstruit = {
  id: string;
  titre: string;
  ouverture: { jours: number | null; le: Date | null };
  optionnel: boolean;
  messageFin: string | null;
  lecons: LeconConstructeur[];
};

const AIDE_TYPE: Record<TypeLecon, string> = {
  VIDEO: "Une vidéo, avec sa description en Markdown",
  TEXTE: "Un texte en Markdown",
  QUIZ: `Questions à choix, seuil de 70${FINE}%`,
  ATELIER: "Une consigne et un livrable corrigé",
  CHECKLIST: "Des étapes à cocher",
  JALON: "Se valide seul à la fin du module",
};

// Ligne d'une leçon, liste dense (piste B du 2026-12-13) : état, numéro, type, titre et ce qui manque, chapitres, durée,
// actions. Sous 600 px de contenu : état, titre et actions ; ce qui manque, la durée et les chapitres passent dessous.
const GRILLE_LECON =
  "grid grid-cols-[16px_minmax(0,1fr)_auto] items-center gap-x-3 @min-[600px]:grid-cols-[16px_20px_16px_minmax(0,1fr)_auto_48px_auto] @min-[600px]:gap-x-2.5";

// Une leçon vidéo qui a sa vidéo (Vimeo, ou ancienne copie) : elle se chapitre.
export const videoPrete = (l: Pick<LeconConstructeur, "type" | "videoCle" | "vimeoId">) => l.type === "VIDEO" && Boolean(l.videoCle || l.vimeoId);

// Ordre affiché tout de suite au déplacement (optimiste), effacé quand la page rechargée porte le même ordre ou
// qu'un élément apparaît ou disparaît ; `revenir()` le retire si le serveur refuse.
export function useOrdreOptimiste<T extends { id: string }>(elements: T[]) {
  const [ordre, setOrdre] = useState<string[] | null>(null);
  const ids = elements.map((e) => e.id);
  if (ordre !== null && (ordre.join() === ids.join() || ordre.length !== ids.length || ordre.some((id) => !ids.includes(id)))) setOrdre(null);
  const affiches = ordre ? ordre.map((id) => elements.find((e) => e.id === id)!).filter(Boolean) : elements;
  function deplacer(id: string, sens: -1 | 1) {
    const actuel = affiches.map((e) => e.id);
    const i = actuel.indexOf(id);
    const j = i + sens;
    if (i < 0 || j < 0 || j >= actuel.length) return false;
    [actuel[i], actuel[j]] = [actuel[j], actuel[i]];
    setOrdre(actuel);
    return true;
  }
  return { affiches, deplacer, poser: (ids: string[]) => setOrdre(ids), revenir: () => setOrdre(null) };
}

// Élément déplacé d'un ordre à l'autre (un seul à la fois) et sa nouvelle place, de 1 en tête ; null si rien n'a bougé.
export function elementDeplace(avant: string[], apres: string[]) {
  if (avant.join() === apres.join()) return null;
  for (const id of avant) {
    const sans = (liste: string[]) => liste.filter((x) => x !== id).join();
    if (sans(avant) === sans(apres)) return { id, position: apres.indexOf(id) + 1 };
  }
  return null;
}

// Alt+↑ et Alt+↓ sur une ligne du programme (bande de module ou leçon) : déplacer d'un cran. Pas pendant la saisie
// d'un titre (Alt+flèche y déplace le curseur).
function sensAlt(e: KeyboardEvent): -1 | 1 | null {
  if (!e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return null;
  if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return null;
  return e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : null;
}

export function ModuleConstructeur({
  formationId,
  module,
  numero,
  colonneNumero,
  premier,
  dernier,
  ouvert,
  onOuvertChange,
  onDeplacer,
  nouveau,
  onNomme,
}: {
  formationId: string;
  module: ModuleConstruit;
  numero: number;
  // Faux quand aucun module de la formation n'affiche son numéro (tous les titres se numérotent, ou bonus) : au
  // téléphone, la colonne du numéro se retire et le titre du module s'aligne sur ceux de ses leçons.
  colonneNumero: boolean;
  premier: boolean;
  dernier: boolean;
  ouvert: boolean;
  onOuvertChange: (ouvert: boolean) => void;
  onDeplacer: (sens: -1 | 1) => void;
  // Module tout juste ajouté : son titre prend le focus
  nouveau: boolean;
  onNomme: () => void;
}) {
  const { suivre } = useEnregistrement();
  const programme = useProgramme();
  const [reglerOuverture, setReglerOuverture] = useState(false);
  // « Renommer le module » (menu « … ») : le titre prend le focus. Au doigt, c'est la seule entrée : toucher la bande
  // déplie ou replie le module au lieu d'ouvrir le clavier.
  const [renommage, setRenommage] = useState(false);
  const ouverture = libelleOuverture(module.ouverture);
  // Module optionnel (bonus), basculé tout de suite par le menu, effacé quand la page rechargée dit la même chose.
  const [optionnelLocal, setOptionnelLocal] = useState<boolean | null>(null);
  if (optionnelLocal !== null && optionnelLocal === module.optionnel) setOptionnelLocal(null);
  const optionnel = optionnelLocal ?? module.optionnel;
  // « Chapitre 7 : Les APIs » se numérote déjà : pas de « Module 8 » à côté.
  const numerote = titreNumerote(module.titre);
  const rang = String(numero).padStart(2, "0");
  // « module 3 », ou « bonus » : un module facultatif n'a pas de numéro, celui qu'il recevrait est celui du module suivant.
  const designation = designationModule(numero, optionnel);
  const { affiches, deplacer, poser, revenir } = useOrdreOptimiste(module.lecons);
  // Leçons retirées de la vue en attendant la réponse du serveur (suppression)
  const [masquees, setMasquees] = useState<ReadonlySet<string>>(new Set());
  // Leçons en cours d'ajout : une ligne en attente, puis le titre de la nouvelle leçon prend le focus
  const [ajouts, setAjouts] = useState<{ cle: string; type: TypeLecon; id?: string }[]>([]);
  const aRetirer = useRef<string | null>(null);
  const [aRenommer, setARenommer] = useState<string | null>(null);
  const lecons = affiches.filter((l) => !masquees.has(l.id));
  const ids = module.lecons.map((l) => l.id);
  const listeIds = ids.join();
  const enAttente = ajouts.filter((a) => !a.id || !ids.includes(a.id));
  const nb = lecons.length;
  const aPreparer = lecons.filter((l) => l.aFaire).length;
  const pretes = lecons.filter(prete).length;

  // La page rechargée montre la leçon ajoutée : sa ligne en attente s'efface, son titre s'ouvre à la saisie (`aRenommer`).
  useEffect(() => {
    const id = aRetirer.current;
    if (!id || !listeIds.split(",").includes(id)) return;
    aRetirer.current = null;
    setAjouts((a) => a.filter((x) => x.id !== id));
  }, [listeIds]);

  async function ajouter(type: TypeLecon) {
    const cle = identifiantCourt();
    setAjouts((a) => [...a, { cle, type }]);
    onOuvertChange(true);
    const r = await suivre(() => ajouterLecon({ moduleId: module.id, type }));
    if (r?.ok) {
      aRetirer.current = r.donnees.id;
      setARenommer(r.donnees.id);
      setAjouts((a) => a.map((x) => (x.cle === cle ? { ...x, id: r.donnees.id } : x)));
    } else setAjouts((a) => a.filter((x) => x.cle !== cle));
  }

  // Ordre posé par la poignée (glisser, ou Espace puis flèches) : la leçon déplacée va à sa nouvelle place, d'un coup.
  async function poserLecons(ordre: string[]) {
    const deplacee = elementDeplace(
      lecons.map((l) => l.id),
      ordre,
    );
    if (!deplacee) return;
    poser([...ordre, ...affiches.filter((l) => masquees.has(l.id)).map((l) => l.id)]);
    const r = await suivre(() => deplacerLeconVers({ id: deplacee.id, moduleId: module.id, position: deplacee.position }));
    if (!r?.ok) revenir();
  }

  // Un cran dans le module ; au bord, la leçon passe dans le module voisin (fin du précédent, tête du suivant).
  async function deplacerLeconOptimiste(id: string, sens: -1 | 1) {
    if (!deplacer(id, sens)) return programme.changerDeModule(id, module.id, sens);
    programme.focaliserLigne(`lecon:${id}`);
    const r = await suivre(() => deplacerLecon({ id, sens }));
    if (!r?.ok) revenir();
  }

  async function supprimer(id: string) {
    setMasquees((m) => new Set(m).add(id));
    const r = await suivre(() => supprimerLecon({ id }));
    if (!r?.ok)
      setMasquees((m) => {
        const copie = new Set(m);
        copie.delete(id);
        return copie;
      });
    else {
      const desactivees = phraseDesactivees(r.donnees.desactivees);
      if (desactivees) toast.success(desactivees);
    }
  }

  // Supprimer le module (vide) : ses automatisations sont lues d'abord. Aucune : il part aussitôt, comme avant ; sinon une
  // confirmation les nomme (refus si l'une part de lui, désactivation si une étape le vise).
  const [suppression, setSuppression] = useState<UsageContenu | null>(null);
  const refusModule = Boolean(suppression?.sources.length);
  async function demanderSuppressionModule() {
    try {
      const r = await usageModule({ id: module.id });
      if (!r.ok) return void toast.error(r.erreur);
      if (usageVide(r.donnees)) return void supprimerLeModule();
      setSuppression(r.donnees);
    } catch (erreur) {
      console.error(erreur);
      toast.error("Les automatisations liées à ce module n’ont pas pu être lues. Vérifiez votre connexion puis réessayez.");
    }
  }
  async function supprimerLeModule() {
    setSuppression(null);
    const r = await suivre(() => supprimerModule({ id: module.id }));
    const desactivees = r?.ok ? phraseDesactivees(r.donnees.desactivees) : null;
    if (desactivees) toast.success(desactivees);
  }

  // Bonus ou obligatoire : « Annuler » 10 s dans le toast remet l'état d'avant. Rien n'est envoyé aux élèves ni recalculé
  // après coup (reglerModuleOptionnel).
  async function basculerOptionnel(voulu: boolean, annulable = true) {
    setOptionnelLocal(voulu);
    const r = await suivre(() => reglerModuleOptionnel({ id: module.id, optionnel: voulu }));
    if (!r?.ok) return setOptionnelLocal(null);
    const message = voulu
      ? `Module en bonus${FINE}: l’élève peut le passer, la formation et l’attestation de fin ne l’attendent plus.`
      : "Module de nouveau obligatoire.";
    if (annulable) toastAnnulable(message, () => void basculerOptionnel(!voulu, false));
  }


  const publiees = lecons.filter((l) => l.statut === "PUBLIEE").length;
  const dureeModule = formaterMinutes(lecons.reduce((n, l) => n + (l.secondes ?? 0), 0));

  return (
    // Un bloc par module (2026-12-06) : la bande et ses leçons dans un même cadre, de l'air entre deux modules.
    <section
      id={`module-${module.id}`}
      aria-labelledby={`titre-module-${module.id}`}
      className={cn(cardVariants({ variant: "cadre" }), "scroll-mt-4 gap-0 dark:border-line-strong")}
    >
      <h2 id={`titre-module-${module.id}`} className="sr-only">
        {optionnel ? "Bonus" : `Module ${numero}`}
        {FINE}: {module.titre}
      </h2>
      <AccordionItem value={module.id} className="border-b-0">
        {/* Bande du module (piste B du 2026-12-13) sur papier gris : chevron, numéro (sauf si le titre se numérote déjà :
            sa colonne reste, les titres s'alignent), « Bonus », titre ; puis l'avancement (anneau et « 3/5 publiées »), la
            durée du module et ce qui reste à préparer ; enfin les actions : message de fin, ouverture différée, ajout d'une
            leçon, poignée, menu. Au téléphone, l'avancement passe sous le titre et la poignée se retire : on déplace par
            le menu. Au doigt, toute la bande déplie et replie ; on renomme par le menu. */}
        <div
          data-ligne
          data-cle={`module:${module.id}`}
          onKeyDown={(e) => {
            const sens = sensAlt(e);
            if (sens === null) return;
            e.preventDefault();
            if (!(sens < 0 ? premier : dernier)) onDeplacer(sens);
          }}
          className={cn(
            "relative grid items-center gap-x-2 bg-surface-2 py-2 pr-[max(8px,calc(var(--spacing-bloc)-8px))] pl-[max(8px,calc(var(--spacing-bloc)-8px))] @min-[600px]:gap-x-2.5",
            colonneNumero
              ? "grid-cols-[32px_22px_minmax(0,1fr)_auto] @min-[600px]:grid-cols-[32px_22px_minmax(0,1fr)_auto_auto]"
              : "grid-cols-[32px_minmax(0,1fr)_auto] @min-[600px]:grid-cols-[32px_minmax(0,1fr)_auto_auto]",
          )}
        >
          {/* Au doigt, toute la bande déplie et replie : une zone sous le chevron et les actions, au-dessus du titre et du
              compte, ignorée des lecteurs d'écran et du clavier (le chevron reste le bouton). Le champ du titre ne prend
              le doigt qu'une fois ouvert par « Renommer le module » (sinon l'ajustement tactile de Chrome le choisit). */}
          <div aria-hidden="true" onClick={() => onOuvertChange(!ouvert)} className="absolute inset-0 hidden pointer-coarse:block" />
          {/* Le titre du module est le h2 caché au-dessus : l'en-tête de l'accordéon ne porte que le chevron. */}
          <AccordionHeader render={<div />} className="flex @max-[600px]:row-span-2 @max-[600px]:self-start">
            <AccordionTrigger
              className="w-8 pointer-coarse:min-h-8"
              render={
                <Button
                  data-cible
                  variant="ghost"
                  size="icon-sm"
                  className="aria-expanded:bg-transparent aria-expanded:hover:bg-hover"
                  aria-label={ouvert ? `Replier le ${designation}` : `Déplier le ${designation}`}
                />
              }
            >
              <ChevronDown data-chevron className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
            </AccordionTrigger>
          </AccordionHeader>
          {/* Numéro du module (« 03 »), en chiffres tabulaires. Il a sa colonne quand tous les modules en affichent un (elle
              reste vide pour un bonus, dont la pastille tient lieu de numéro comme chez l'élève, numeroDuModule). Dès qu'un
              titre se numérote lui-même (« Module 3 - … »), plus de colonne : elle serait vide presque partout et pousserait
              les titres loin du chevron ; le module qui a encore besoin de son numéro le porte devant son titre. */}
          {colonneNumero ? (
            <span className="donnee text-[0.8125rem] text-ink-3 @max-[600px]:row-span-2 @max-[600px]:self-start @max-[600px]:pt-[7px]" aria-hidden="true">
              {optionnel ? null : rang}
            </span>
          ) : null}
          <div className={cn("flex min-w-0 items-center gap-2", !colonneNumero && "-ml-1.5 @min-[600px]:-ml-1")}>
            {!colonneNumero && !numerote && !optionnel ? (
              <span className="donnee flex-none text-[0.8125rem] text-ink-3" aria-hidden="true">
                {rang}
              </span>
            ) : null}
            {optionnel ? (
              <Badge variant="neutre" className="flex-none">
                Bonus
              </Badge>
            ) : null}
            <div className="grid min-w-0 flex-1">
              <TitreSurPlace
                valeur={module.titre}
                libelle={`Titre du ${designation}`}
                cle={`module:${module.id}`}
                enregistrer={(titre) => renommerModule({ id: module.id, titre })}
                autoFocus={renommage || nouveau}
                onFin={() => {
                  setRenommage(false);
                  if (nouveau) onNomme();
                }}
                className="titre-module min-h-0 py-0.5 focus:relative focus:z-20 pointer-coarse:pointer-events-none focus:pointer-events-auto @min-[760px]:max-w-[560px]"
              />
            </div>
          </div>
          {/* Avancement du module : les nombres en chiffres tabulaires, les mots en Inter. « À préparer » toujours écrit :
              l'ambre seul ne le dit pas (un état n'est jamais dit par la couleur seule). */}
          <p
            className={cn(
              "texte-meta row-start-2 -mt-0.5 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 whitespace-nowrap text-ink-3 @min-[600px]:row-start-1 @min-[600px]:mt-0",
              colonneNumero ? "col-start-3 @min-[600px]:col-start-4" : "col-start-2 -ml-1.5 @min-[600px]:col-start-3 @min-[600px]:ml-0",
            )}
          >
            {nb ? (
              <span className="inline-flex items-center gap-1.5">
                <Anneau fait={publiees} total={nb} />
                <span aria-hidden="true">
                  <span className="donnee text-ink-2">
                    {formaterNombre(publiees)}/{formaterNombre(nb)}
                  </span>{" "}
                  publiée{publiees > 1 ? "s" : ""}
                </span>
                <span className="sr-only">
                  {formaterNombre(publiees)} leçon{publiees > 1 ? "s" : ""} publiée{publiees > 1 ? "s" : ""} sur {formaterNombre(nb)}
                </span>
              </span>
            ) : (
              <span>Aucune leçon</span>
            )}
            {dureeModule ? <span className="donnee">{dureeModule}</span> : null}
            {aPreparer ? (
              <span className="text-warn-text">
                <span className="donnee">{formaterNombre(aPreparer)}</span> à préparer
              </span>
            ) : null}
          </p>
          <div
            className={cn(
              "relative z-10 row-start-1 flex items-center gap-0.5 @max-[600px]:row-span-2 @max-[600px]:self-start",
              colonneNumero ? "col-start-4 @min-[600px]:col-start-5" : "col-start-3 @min-[600px]:col-start-4",
            )}
          >
            {module.messageFin ? (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Link
                      href={`/admin/formations/${formationId}?onglet=reglages#reglages-messages-fin`}
                      aria-label={`Message de fin du ${designation}, dans Réglages`}
                      className={cn(buttonVariants({ variant: "ghost", size: "icon-sm" }), "text-ink-3")}
                    />
                  }
                >
                  <Mail strokeWidth={1.75} aria-hidden="true" />
                </TooltipTrigger>
                <TooltipContent>Message de fin écrit</TooltipContent>
              </Tooltip>
            ) : null}
            {ouverture ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setReglerOuverture(true)}
                // Sous 920 px de liste, le libellé cède la place au titre du module (qui passait sur deux lignes) : le cadenas seul, la date à l'infobulle.
                title={ouverture}
                aria-label={`Ouverture du ${designation}${FINE}: ${ouverture}`}
                className="font-normal text-ink-3 @max-[920px]:size-8 @max-[920px]:px-0"
              >
                <Lock strokeWidth={1.75} aria-hidden="true" />
                <span className="@max-[920px]:hidden">{ouverture}</span>
              </Button>
            ) : null}
            <MenuAjoutLecon
              onAjouter={ajouter}
              declencheur={<Button variant="ghost" size="icon-sm" title="Ajouter une leçon" aria-label={`Ajouter une leçon au ${designation}`} />}
            >
              <Plus strokeWidth={1.75} aria-hidden="true" />
            </MenuAjoutLecon>
            <SortableListHandle value={module.id} aria-label={`Déplacer le ${designation}`} className="@max-[600px]:hidden">
              <GripVertical strokeWidth={1.75} aria-hidden="true" />
            </SortableListHandle>
            <Menu>
              <MenuTrigger render={<Button data-menu variant="ghost" size="icon-sm" aria-label={`Actions du ${designation}`} />}>
                <MoreHorizontal strokeWidth={1.75} aria-hidden="true" />
              </MenuTrigger>
              <MenuContent align="end" className="w-64">
                {/* Après la fermeture du menu, qui rend le focus à son bouton : le titre le prend ensuite. */}
                <MenuItem onSelect={() => setTimeout(() => setRenommage(true), 0)}>
                  <MenuItemIcon>
                    <PenLine strokeWidth={1.75} aria-hidden="true" />
                  </MenuItemIcon>
                  Renommer le module
                </MenuItem>
                <MenuItem onSelect={() => setReglerOuverture(true)}>
                  <MenuItemIcon>
                    <CalendarClock strokeWidth={1.75} aria-hidden="true" />
                  </MenuItemIcon>
                  Ouverture du module…
                </MenuItem>
                {/* Bonus : l'élève peut passer le module, la fin de la formation et l'attestation de fin ne
                    l'attendent pas. */}
                <MenuItem onSelect={() => void basculerOptionnel(!optionnel)}>
                  <MenuItemIcon>
                    <CircleDashed strokeWidth={1.75} aria-hidden="true" />
                  </MenuItemIcon>
                  {optionnel ? "Rendre le module obligatoire" : "Marquer en bonus (facultatif)"}
                </MenuItem>
                {/* Une entrée sans effet possible est masquée, pas grisée (2026-11-13) ; seul « Supprimer » reste grisé
                    avec sa raison. Le message de fin se règle dans Réglages, avec celui de la formation. */}
                {pretes ? (
                  <MenuItem onSelect={() => programme.demanderPublication({ moduleId: module.id, nom: `du ${designation}` }, pretes)}>
                    <MenuItemIcon>
                      <Send strokeWidth={1.75} aria-hidden="true" />
                    </MenuItemIcon>
                    Publier les leçons prêtes ({pretes})
                  </MenuItem>
                ) : null}
                <MenuSeparator />
                <MenuItem onSelect={() => programme.ouvrirDeplacer({ genre: "module", id: module.id, titre: module.titre })}>
                  <MenuItemIcon>
                    <CornerDownRight strokeWidth={1.75} aria-hidden="true" />
                  </MenuItemIcon>
                  Déplacer vers…
                </MenuItem>
                {premier ? null : (
                  <MenuItem shortcut="alt+arrowup" onSelect={() => onDeplacer(-1)}>
                    <MenuItemIcon>
                      <ArrowUp strokeWidth={1.75} aria-hidden="true" />
                    </MenuItemIcon>
                    Monter le module
                    <MenuShortcut />
                  </MenuItem>
                )}
                {dernier ? null : (
                  <MenuItem shortcut="alt+arrowdown" onSelect={() => onDeplacer(1)}>
                    <MenuItemIcon>
                      <ArrowDown strokeWidth={1.75} aria-hidden="true" />
                    </MenuItemIcon>
                    Descendre le module
                    <MenuShortcut />
                  </MenuItem>
                )}
                <MenuSeparator />
                <MenuItem destructive disabled={nb > 0} onSelect={demanderSuppressionModule}>
                  <MenuItemIcon>
                    <Trash2 strokeWidth={1.75} aria-hidden="true" />
                  </MenuItemIcon>
                  {nb > 0 ? "Supprimer (le module doit être vide)" : "Supprimer le module"}
                </MenuItem>
              </MenuContent>
            </Menu>
          </div>
          <FenetreOuverture moduleId={module.id} designation={designation} ouverture={module.ouverture} ouvert={reglerOuverture} onOuvertChange={setReglerOuverture} />
          <AlertDialog open={suppression !== null} onOpenChange={(ouverte) => (ouverte ? undefined : setSuppression(null))}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogMedia>
                  <Trash2 strokeWidth={1.75} aria-hidden="true" />
                </AlertDialogMedia>
                <AlertDialogTitle>
                  Supprimer «{FINE}
                  {module.titre}
                  {FINE}»{FINE}?
                </AlertDialogTitle>
              </AlertDialogHeader>
              <AlertDialogBody>
                {refusModule ? null : <AlertDialogDescription>Le module est vide{FINE}: rien d’autre n’est effacé.</AlertDialogDescription>}
                {suppression ? <AutomatisationsLiees usage={suppression} sujet="Ce module" cible="ce module" /> : null}
              </AlertDialogBody>
              <AlertDialogFooter>
                <AlertDialogClose render={<Button variant="ghost" />}>{refusModule ? "Fermer" : "Annuler"}</AlertDialogClose>
                {refusModule ? null : (
                  <AlertDialogClose value="confirm" action={() => void supprimerLeModule()} render={<Button variant="destructive" />}>
                    <Trash2 strokeWidth={1.75} aria-hidden="true" />
                    Supprimer le module
                  </AlertDialogClose>
                )}
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>

        <AccordionPanel>
          {nb || enAttente.length ? (
            <SortableList
              value={lecons.map((l) => l.id)}
              onValueChange={(ordre) => void poserLecons(ordre)}
              label={(id) => lecons.find((l) => l.id === id)?.titre}
              aria-label={`Leçons du ${designation}`}
              className="grid-cols-1"
            >
              {({ order }) => [
                ...order.map((id) => {
                  const i = lecons.findIndex((l) => l.id === id);
                  const lecon = lecons[i];
                  return lecon ? (
                    <LigneLecon
                      key={lecon.id}
                      formationId={formationId}
                      moduleId={module.id}
                      lecon={lecon}
                      index={i + 1}
                      premiere={i === 0}
                      derniere={i === nb - 1}
                      onDeplacer={(sens) => deplacerLeconOptimiste(lecon.id, sens)}
                      onSupprimer={() => supprimer(lecon.id)}
                      nouvelle={aRenommer === lecon.id}
                      onNommee={() => setARenommer(null)}
                    />
                  ) : null;
                }),
                ...enAttente.map((a, i) => <LigneEnAttente key={a.cle} type={a.type} index={nb + i + 1} />),
              ]}
            </SortableList>
          ) : (
            // Module vide : la première leçon s'ajoute ici ; ensuite, par le « + » de la bande.
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line px-[max(6px,calc(var(--spacing-bloc)-10px))] py-1.5">
              <MenuAjoutLecon onAjouter={ajouter} declencheur={<Button variant="ghost" size="sm" />}>
                <Plus strokeWidth={1.75} aria-hidden="true" />
                Ajouter une leçon
              </MenuAjoutLecon>
              <span className="texte-meta text-ink-3">Aucune leçon dans ce module pour l’instant</span>
            </div>
          )}
        </AccordionPanel>
      </AccordionItem>
    </section>
  );
}

// Menu « Ajouter une leçon » : un type par entrée, avec son aide. Posé sur le « + » de la bande et dans un module vide.
function MenuAjoutLecon({ onAjouter, declencheur, children }: { onAjouter: (type: TypeLecon) => void; declencheur: ReactElement<Record<string, unknown>>; children: ReactNode }) {
  return (
    <Menu>
      <MenuTrigger render={declencheur}>{children}</MenuTrigger>
      <MenuContent align="start" className="w-72">
        {TYPES_LECON.map((type) => {
          const Icone = ICONE_TYPE[type];
          return (
            <MenuItem key={type} className="items-start py-2" onSelect={() => onAjouter(type)}>
              <MenuItemIcon>
                <Icone className="mt-0.5" strokeWidth={1.75} aria-hidden="true" />
              </MenuItemIcon>
              <span className="grid gap-0.5">
                <span>{LIBELLE_TYPE[type]}</span>
                <span className="legende font-normal text-ink-3">{AIDE_TYPE[type]}</span>
              </span>
            </MenuItem>
          );
        })}
      </MenuContent>
    </Menu>
  );
}

// Anneau d'avancement d'un module : leçons publiées sur le total (le texte à côté dit les nombres).
function Anneau({ fait, total }: { fait: number; total: number }) {
  const r = 5.25;
  const tour = 2 * Math.PI * r;
  const part = total ? Math.min(1, fait / total) : 0;
  return (
    <svg viewBox="0 0 14 14" className="size-3.5 flex-none -rotate-90" aria-hidden="true">
      <circle cx="7" cy="7" r={r} fill="none" strokeWidth="1.75" className="stroke-line-strong" />
      {part > 0 ? (
        <circle cx="7" cy="7" r={r} fill="none" strokeWidth="1.75" strokeLinecap="round" strokeDasharray={`${part * tour} ${tour}`} className="stroke-success" />
      ) : null}
    </svg>
  );
}

// État d'une leçon par la forme autant que par la couleur : rond plein coché « Publiée », cercle en pointillé «
// Brouillon », demi-rond ambre « À préparer » (vidéo, questions, étapes ou consigne manquantes). Le mot est lu par les
// lecteurs d'écran et donné au survol.
export function EtatLecon({ publiee, bloquee, className }: { publiee: boolean; bloquee: boolean; className?: string }) {
  const mot = bloquee ? "À préparer" : publiee ? "Publiée" : "Brouillon";
  return (
    <span className={cn("grid size-4 flex-none place-items-center", className)} title={mot}>
      <svg viewBox="0 0 16 16" className={cn("size-3.5", bloquee ? "text-warn" : publiee ? "text-success" : "text-ink-3")} aria-hidden="true">
        {bloquee ? (
          <>
            <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <path d="M8 1.75a6.25 6.25 0 0 0 0 12.5Z" fill="currentColor" />
          </>
        ) : publiee ? (
          <>
            <circle cx="8" cy="8" r="7" fill="currentColor" />
            <path d="m5.1 8.2 2 2 3.9-4.1" fill="none" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="stroke-surface" />
          </>
        ) : (
          <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2.6 2.3" />
        )}
      </svg>
      <span className="sr-only">{mot}</span>
    </span>
  );
}

// Icône du type de leçon, fine et grise, avec son nom pour les lecteurs d'écran.
function IconeType({ type, className }: { type: TypeLecon; className?: string }) {
  const Icone = ICONE_TYPE[type];
  return (
    <span className={cn("place-items-center text-ink-3", className)} title={LIBELLE_TYPE[type]}>
      <Icone className="size-4" strokeWidth={1.75} aria-hidden="true" />
      <span className="sr-only">{LIBELLE_TYPE[type]}</span>
    </span>
  );
}

// Ligne d'une leçon qu'on vient d'ajouter, le temps que le serveur la crée
function LigneEnAttente({ type, index }: { type: TypeLecon; index: number }) {
  return (
    <li className={cn(GRILLE_LECON, "min-h-10 animate-entree border-t border-line px-bloc py-1")} aria-busy="true">
      <EtatLecon publiee={false} bloquee={false} />
      <span className="donnee hidden text-right text-xs text-ink-3 @min-[600px]:block">{index}</span>
      <IconeType type={type} className="hidden @min-[600px]:grid" />
      <span className="truncate text-sm text-ink-3">{TITRE_PAR_TYPE[type]}</span>
      <span className="col-start-3 row-start-1 grid size-8 place-items-center text-ink-3 @min-[600px]:col-start-7">
        <Spinner libelle="Ajout de la leçon" />
      </span>
    </li>
  );
}

// Visible au survol, au focus et sur la ligne choisie (au doigt, toujours) ; un menu ouvert la garde visible.
const AU_SURVOL =
  "pointer-fine:opacity-0 pointer-fine:transition-opacity pointer-fine:group-hover/ligne:opacity-100 pointer-fine:group-focus-within/ligne:opacity-100 pointer-fine:group-data-[choisie]/ligne:opacity-100 pointer-fine:has-[[aria-expanded=true]]:opacity-100";

function LigneLecon({
  formationId,
  moduleId,
  lecon,
  index,
  premiere,
  derniere,
  onDeplacer,
  onSupprimer,
  nouvelle,
  onNommee,
}: {
  formationId: string;
  moduleId: string;
  lecon: LeconConstructeur;
  index: number;
  premiere: boolean;
  derniere: boolean;
  onDeplacer: (sens: -1 | 1) => void;
  onSupprimer: () => void;
  // Leçon tout juste ajoutée : son titre s'ouvre à la saisie, sans passer par « Renommer »
  nouvelle: boolean;
  onNommee: () => void;
}) {
  const router = useRouter();
  const { suivre } = useEnregistrement();
  const programme = useProgramme();
  const [aSupprimer, setASupprimer] = useState(false);
  // Automatisations liées à la leçon, lues à l'ouverture de la confirmation (une lecture plus ancienne est ignorée)
  const [usage, setUsage] = useState<UsageContenu | null>(null);
  const [erreurUsage, setErreurUsage] = useState<string | null>(null);
  const lecture = useRef(0);
  const refus = Boolean(usage?.sources.length);
  // « Renommer » (menu « … ») : le titre devient un champ le temps de la saisie.
  const [renommage, setRenommage] = useState(false);
  const [statut, setStatut] = useStatutOptimiste(lecon.statut);
  const publiee = statut === "PUBLIEE";
  const bloquee = lecon.aFaire !== null;
  const choisie = programme.selection === lecon.id;
  const lien = `/admin/formations/${formationId}/lecons/${lecon.id}`;
  const chapitrable = videoPrete(lecon);
  const nbChapitres = lecon.chapitres?.length ?? 0;

  function ouvrirSuppression() {
    const n = ++lecture.current;
    setUsage(null);
    setErreurUsage(null);
    setASupprimer(true);
    usageLecon({ id: lecon.id })
      .then((r) => {
        if (n !== lecture.current) return;
        if (r.ok) setUsage(r.donnees);
        else setErreurUsage(r.erreur);
      })
      .catch((erreur: unknown) => {
        console.error(erreur);
        if (n === lecture.current) setErreurUsage("Les automatisations liées à cette leçon n’ont pas pu être lues. La suppression les vérifiera.");
      });
  }

  async function publier(valeur: boolean) {
    setStatut(valeur ? "PUBLIEE" : "BROUILLON");
    const r = await suivre(() => changerStatutLecon({ id: lecon.id, statut: valeur ? "PUBLIEE" : "BROUILLON" }));
    if (!r?.ok) setStatut(null);
  }

  // On n'écrit que l'exception (piste B) : ce qui manque (ambre), « Brouillon », un texte encore vide. Une leçon publiée
  // et complète n'écrit rien : son rond coché le dit.
  const exception = bloquee
    ? { texte: publiee ? `Publiée, ${enMinuscule(lecon.aFaire!)}` : lecon.aFaire!, attention: true }
    : !publiee
      ? { texte: lecon.detail === "Texte à écrire" ? "Brouillon, texte à écrire" : "Brouillon", attention: false }
      : lecon.detail === "Texte à écrire"
        ? { texte: "Texte à écrire", attention: false }
        : null;
  const motChapitres = `${formaterNombre(nbChapitres)} chapitre${nbChapitres > 1 ? "s" : ""}`;

  return (
    // Écran large (panneau de la leçon à droite) : un clic sur la ligne la choisit et l'ouvre dans le panneau, un second
    // clic ouvre l'éditeur. Ailleurs, la ligne ouvre l'éditeur (le lien du titre la couvre). Le menu, la poignée et les
    // chapitres passent au-dessus. Alt+↑ et Alt+↓ la déplacent d'un cran (au bord du module, dans le module voisin).
    <SortableListItem
      value={lecon.id}
      data-ligne
      data-cle={`lecon:${lecon.id}`}
      data-choisie={choisie || undefined}
      aria-current={choisie || undefined}
      onKeyDown={(e) => {
        const sens = sensAlt(e);
        if (sens === null) return;
        e.preventDefault();
        onDeplacer(sens);
      }}
      className={cn(
        GRILLE_LECON,
        "group/ligne relative min-h-10 gap-y-0.5 border-t border-line px-bloc py-[3px] transition-colors hover:bg-hover data-[choisie]:bg-choisi data-[dragging]:bg-surface pointer-coarse:min-h-11",
      )}
    >
      <EtatLecon publiee={publiee} bloquee={bloquee} className="@max-[600px]:row-span-2 @max-[600px]:self-start @max-[600px]:mt-[9px]" />
      <span className="donnee hidden text-right text-xs text-ink-3 @min-[600px]:block" aria-hidden="true">
        {index}
      </span>
      <IconeType type={lecon.type} className="hidden @min-[600px]:grid" />
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5">
        {renommage || nouvelle ? (
          <TitreSurPlace
            id={`titre-lecon-${lecon.id}`}
            valeur={lecon.titre}
            libelle={`Titre de la leçon ${index}, ${LIBELLE_TYPE[lecon.type].toLowerCase()}`}
            cle={`lecon:${lecon.id}`}
            enregistrer={(titre) => renommerLecon({ id: lecon.id, titre })}
            autoFocus
            onFin={() => {
              setRenommage(false);
              if (nouvelle) onNommee();
            }}
            className="relative z-10 min-w-0 flex-1 text-sm pointer-coarse:text-[0.9375rem]"
          />
        ) : (
          // Anneau rentré : il reste dans la colonne du titre au lieu de couper la colonne voisine.
          <Link
            id={`titre-lecon-${lecon.id}`}
            data-cible
            href={lien}
            onClick={(e) => {
              if (!programme.inspecteur || choisie || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              e.preventDefault();
              programme.choisir(lecon.id);
            }}
            className="anneau-dedans -mx-2 block min-w-0 rounded-md px-2 py-[7px] text-sm leading-snug text-ink after:absolute after:inset-0 after:content-[''] pointer-coarse:text-[0.9375rem]"
          >
            <TitreEmoji titre={lecon.titre} />
          </Link>
        )}
        {exception ? (
          <span className={cn("texte-meta hidden whitespace-nowrap @min-[600px]:inline", exception.attention ? "text-warn-text" : "text-ink-3")}>
            {exception.texte}
          </span>
        ) : null}
      </div>
      {/* Chapitres de la vidéo : « N chapitres » ouvre le chapitrage ; sans chapitre, « Chapitrer » au survol. */}
      <div className="relative z-10 hidden justify-end @min-[600px]:flex">
        {!chapitrable ? null : nbChapitres ? (
          <button
            type="button"
            onClick={() => programme.ouvrirChapitrage(lecon.id)}
            aria-label={`Chapitrage de ${guillemets(lecon.titre)}${FINE}: ${motChapitres}`}
            className="anneau-dedans texte-meta inline-flex h-6 items-center gap-1 rounded-full border border-line bg-surface px-2 text-ink-2 transition-colors hover:border-line-strong hover:text-ink dark:border-line-strong"
          >
            <ListVideo className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span className="donnee">{formaterNombre(nbChapitres)}</span>
            <span className="@max-[760px]:sr-only">chapitre{nbChapitres > 1 ? "s" : ""}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => programme.ouvrirChapitrage(lecon.id)}
            aria-label={`Chapitrer ${guillemets(lecon.titre)}`}
            className={cn(
              "anneau-dedans texte-meta inline-flex h-6 items-center gap-1 rounded-full border border-dashed border-line-strong px-2 text-ink-3 hover:text-ink pointer-coarse:hidden",
              AU_SURVOL,
            )}
          >
            <Plus className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
            Chapitrer
          </button>
        )}
      </div>
      {/* Une seule règle pour la durée (lib/constructeur.ts, detailLecon) : écrite quand elle est connue, rien sinon. */}
      <span className="donnee hidden text-right text-xs text-ink-3 @min-[600px]:block">{lecon.duree}</span>
      <div className={cn("relative z-10 col-start-3 row-start-1 -mr-2 flex items-center gap-0.5 @min-[600px]:col-start-7", AU_SURVOL)}>
        <SortableListHandle value={lecon.id} aria-label={`Déplacer ${guillemets(lecon.titre)}`} className="@max-[600px]:hidden">
          <GripVertical strokeWidth={1.75} aria-hidden="true" />
        </SortableListHandle>
        <Menu>
          <MenuTrigger render={<Button data-menu variant="ghost" size="icon-sm" aria-label={`Actions de ${guillemets(lecon.titre)}`} />}>
            <MoreHorizontal strokeWidth={1.75} aria-hidden="true" />
          </MenuTrigger>
          <MenuContent align="end" className="w-64">
            {/* Sur grand écran, la ligne choisit la leçon : l'éditeur s'ouvre aussi d'ici. */}
            {programme.inspecteur ? (
              <MenuItem onSelect={() => router.push(lien)}>
                <MenuItemIcon>
                  <PanelRightOpen strokeWidth={1.75} aria-hidden="true" />
                </MenuItemIcon>
                Ouvrir l’éditeur
              </MenuItem>
            ) : null}
            {/* Après la fermeture du menu, qui rend le focus à son bouton : le champ du titre le prend ensuite. */}
            <MenuItem onSelect={() => setTimeout(() => setRenommage(true), 0)}>
              <MenuItemIcon>
                <PenLine strokeWidth={1.75} aria-hidden="true" />
              </MenuItemIcon>
              Renommer
            </MenuItem>
            {chapitrable ? (
              <MenuItem onSelect={() => programme.ouvrirChapitrage(lecon.id)}>
                <MenuItemIcon>
                  <ListVideo strokeWidth={1.75} aria-hidden="true" />
                </MenuItemIcon>
                Chapitrage…
              </MenuItem>
            ) : null}
            {publiee ? (
              <MenuItem onSelect={() => publier(false)}>
                <MenuItemIcon>
                  <EyeOff strokeWidth={1.75} aria-hidden="true" />
                </MenuItemIcon>
                Repasser en brouillon
              </MenuItem>
            ) : bloquee ? null : (
              // Leçon incomplète : pas d'entrée grisée, l'état de la ligne dit déjà ce qui manque (2026-11-13).
              <MenuItem onSelect={() => publier(true)}>
                <MenuItemIcon>
                  <Send strokeWidth={1.75} aria-hidden="true" />
                </MenuItemIcon>
                Publier
              </MenuItem>
            )}
            <MenuSeparator />
            <MenuItem onSelect={() => programme.ouvrirDeplacer({ genre: "lecon", id: lecon.id, titre: lecon.titre, moduleId })}>
              <MenuItemIcon>
                <CornerDownRight strokeWidth={1.75} aria-hidden="true" />
              </MenuItemIcon>
              Déplacer vers…
            </MenuItem>
            {/* Au bord du module, monter ou descendre fait passer la leçon dans le module voisin. */}
            {premiere && programme.plan[0]?.id === moduleId ? null : (
              <MenuItem shortcut="alt+arrowup" onSelect={() => onDeplacer(-1)}>
                <MenuItemIcon>
                  <ArrowUp strokeWidth={1.75} aria-hidden="true" />
                </MenuItemIcon>
                {premiere ? "Monter au module précédent" : "Monter"}
                <MenuShortcut />
              </MenuItem>
            )}
            {derniere && programme.plan.at(-1)?.id === moduleId ? null : (
              <MenuItem shortcut="alt+arrowdown" onSelect={() => onDeplacer(1)}>
                <MenuItemIcon>
                  <ArrowDown strokeWidth={1.75} aria-hidden="true" />
                </MenuItemIcon>
                {derniere ? "Descendre au module suivant" : "Descendre"}
                <MenuShortcut />
              </MenuItem>
            )}
            <MenuSeparator />
            <MenuItem destructive disabled={lecon.suivie} onSelect={ouvrirSuppression}>
              <MenuItemIcon>
                <Trash2 strokeWidth={1.75} aria-hidden="true" />
              </MenuItemIcon>
              {lecon.suivie ? "Supprimer (déjà suivie)" : "Supprimer la leçon"}
            </MenuItem>
          </MenuContent>
        </Menu>
      </div>
      {/* Sous 600 px, sous le titre : ce qui manque, la durée, les chapitres. */}
      {exception || lecon.duree || nbChapitres ? (
        <p className="texte-meta col-start-2 row-start-2 -mt-1 flex min-w-0 flex-wrap gap-x-1.5 pb-1.5 text-ink-3 @min-[600px]:hidden">
          {[
            exception ? (
              <span key="e" className={exception.attention ? "text-warn-text" : undefined}>
                {exception.texte}
              </span>
            ) : null,
            lecon.duree ? (
              <span key="d" className="donnee">
                {lecon.duree}
              </span>
            ) : null,
            // Au doigt, « N chapitres » ouvre le chapitrage comme la puce de l'ordinateur ; sans chapitre, par le menu « … ».
            nbChapitres ? (
              <button
                key="c"
                type="button"
                onClick={() => programme.ouvrirChapitrage(lecon.id)}
                aria-label={`Chapitrage de ${guillemets(lecon.titre)}${FINE}: ${motChapitres}`}
                className="anneau-dedans cible-tactile relative z-10 -my-1.5 inline-flex items-center gap-1 rounded-md py-1.5 text-ink-2 underline decoration-line-strong decoration-dotted underline-offset-[3px]"
              >
                <ListVideo className="size-3.5 flex-none" strokeWidth={1.75} aria-hidden="true" />
                {motChapitres}
              </button>
            ) : null,
          ]
            .filter(Boolean)
            .flatMap((el, i) => (i ? [<span key={`s${i}`} aria-hidden="true">·</span>, el] : [el]))}
        </p>
      ) : null}
      <AlertDialog open={aSupprimer} onOpenChange={(ouverte) => setASupprimer(ouverte)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia>
              <Trash2 strokeWidth={1.75} aria-hidden="true" />
            </AlertDialogMedia>
            <AlertDialogTitle>
              Supprimer «{FINE}
              {lecon.titre}
              {FINE}»{FINE}?
            </AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            {refus ? null : (
              <AlertDialogDescription>
                La leçon et son contenu sont effacés définitivement.{lecon.videoCle ? " Les fichiers de sa vidéo restent stockés." : ""} Aucun élève ne l’a
                encore suivie.
              </AlertDialogDescription>
            )}
            {usage ? <AutomatisationsLiees usage={usage} sujet="Cette leçon" cible="cette leçon" /> : null}
            {erreurUsage ? (
              <Alert variant="attention">
                <CircleAlert strokeWidth={1.75} aria-hidden="true" />
                <AlertDescription>{erreurUsage}</AlertDescription>
              </Alert>
            ) : null}
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="ghost" />}>{refus ? "Fermer" : "Annuler"}</AlertDialogClose>
            {refus ? null : (
              // Le temps de lire les automatisations liées (quelques dizaines de millisecondes), le bouton attend.
              <AlertDialogClose value="confirm" action={() => onSupprimer()} render={<Button variant="destructive" chargement={!usage && !erreurUsage} />}>
                <Trash2 strokeWidth={1.75} aria-hidden="true" />
                Supprimer la leçon
              </AlertDialogClose>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SortableListItem>
  );
}
