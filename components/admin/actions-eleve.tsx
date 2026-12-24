"use client";

import { Eye, KeyRound, Mail, MoreHorizontal } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "@ui-sdk/react/toast";
import { renvoyerInvitation } from "@/app/(admin)/admin/actions";
import { voirEnTantQue } from "@/components/apercu/actions";
import type { TagAcces } from "@/components/admin/donner-acces";
import { FenetreGererAcces } from "@/components/admin/gerer-acces";
import { Button } from "@/components/admin/controles";
import { Menu, MenuContent, MenuItem, MenuItemIcon, MenuTrigger } from "@/components/ui/menu";
import type { StatutAcces } from "@/lib/eleves";
import { deNom } from "@/lib/initiales";

// `finPassee` : la date de fin est dépassée (un retrait ne peut plus être annulé) ; `abonnement` : relié à un abonnement
// Stripe ; `cle` (facultative) : clé du groupe d'accès, pour « Donner à nouveau » depuis la fiche ; `etat` (facultatif) :
// durée d'un accès ouvert en un mot (« À vie », « Jusqu’au 23 nov. »), lue dans « Gérer les accès ».
export type AccesLigne = {
  id: string;
  tag: string;
  statut: StatutAcces;
  origine: string;
  finPassee: boolean;
  abonnement: boolean;
  cle?: string;
  etat?: string;
};
export type EleveMenu = { id: string; nom: string; email: string; jamaisConnecte: boolean };
type Eleve = EleveMenu;

const ERREUR_RESEAU = "L’action n’a pas abouti. Vérifiez votre connexion puis réessayez.";

// Nouveau lien de connexion, depuis le menu d'une ligne (élève jamais connecté) ou depuis la fiche.
function useRenvoiInvitation(eleve: Eleve) {
  const [enCours, demarrer] = useTransition();
  function reinviter() {
    demarrer(async () => {
      try {
        const r = await renvoyerInvitation({ userId: eleve.id });
        if (!r.ok) return void toast.error(r.erreur);
        toast.success(`Lien de connexion envoyé à ${r.donnees.email}.`);
      } catch (erreur) {
        console.error(erreur);
        toast.error(ERREUR_RESEAU);
      }
    });
  }
  return { reinviter, enCours };
}

// « Voir comme cet élève » : ouvre l'espace élève tel qu'il le voit (ses accès, sa progression ; lib/apercu.ts, miroir),
// sans rien écrire sur son compte. La même chose que « Voir en tant que » (components/apercu/voir-en-tant-que.tsx), sans
// avoir à le chercher. La page se recharge en entier sur l'accueil de l'espace élève.
function useVoirCommeEleve(eleve: Eleve) {
  const [enCours, demarrer] = useTransition();
  function voir() {
    demarrer(async () => {
      try {
        const r = await voirEnTantQue({ type: "eleve", id: eleve.id });
        if (!r.ok) return void toast.error(r.erreur);
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- chargement complet voulu
        window.location.assign("/");
      } catch (erreur) {
        console.error(erreur);
        toast.error(ERREUR_RESEAU);
      }
    });
  }
  return { voir, enCours };
}

// Dans l'en-tête de la fiche d'un élève, à droite de son nom (bouton contour, comme « Renvoyer le lien de connexion »).
export function BoutonVoirCommeEleve({ eleve }: { eleve: Eleve }) {
  const { voir, enCours } = useVoirCommeEleve(eleve);
  return (
    <Button variant="outline" chargement={enCours} onClick={() => voir()}>
      <Eye strokeWidth={1.75} aria-hidden="true" />
      Voir comme cet élève
    </Button>
  );
}

// Menu « … » d'une ligne de la liste (sur ordinateur) : gérer ses groupes d'accès (une fenêtre, une case par groupe) et,
// pour un élève jamais connecté qui a un accès ouvert, renvoyer le lien de connexion. La fiche s'ouvre par la ligne
// entière et l'adresse se copie à côté du nom : ces deux entrées ne sont plus doublées ici (2026-11-13).
export function ActionsEleve({ eleve, acces, tags }: { eleve: Eleve; acces: AccesLigne[]; tags: TagAcces[] }) {
  const [gerer, setGerer] = useState(false);
  const { reinviter, enCours } = useRenvoiInvitation(eleve);
  const apercu = useVoirCommeEleve(eleve);
  const ouverts = acces.some((a) => a.statut === "actif" || a.statut === "fin_programmee");

  return (
    <>
      <Menu>
        <MenuTrigger
          render={<Button variant="ghost" size="icon-sm" aria-label={`Actions pour ${eleve.nom}`} aria-busy={enCours || apercu.enCours || undefined} />}
        >
          <MoreHorizontal strokeWidth={1.75} aria-hidden="true" />
        </MenuTrigger>
        <MenuContent align="end" className="w-64">
          <MenuItem onSelect={() => setGerer(true)}>
            <MenuItemIcon>
              <KeyRound strokeWidth={1.75} aria-hidden="true" />
            </MenuItemIcon>
            Gérer les accès
          </MenuItem>
          <MenuItem onSelect={() => apercu.voir()} disabled={apercu.enCours}>
            <MenuItemIcon>
              <Eye strokeWidth={1.75} aria-hidden="true" />
            </MenuItemIcon>
            Voir comme cet élève
          </MenuItem>
          {eleve.jamaisConnecte && ouverts ? (
            <MenuItem onSelect={() => reinviter()}>
              <MenuItemIcon>
                <Mail strokeWidth={1.75} aria-hidden="true" />
              </MenuItemIcon>
              Renvoyer le lien de connexion
            </MenuItem>
          ) : null}
        </MenuContent>
      </Menu>

      <FenetreGererAcces eleve={eleve} acces={acces} tags={tags} ouvert={gerer} onOuvertChange={setGerer} />
    </>
  );
}

// « Gérer les accès » sur la carte d'un élève, au téléphone : le geste le plus fréquent, à portée du pouce (bas droit
// de la carte), au-dessus du lien qui couvre la carte.
export function BoutonGererAccesCarte({ eleve, acces, tags }: { eleve: Eleve; acces: AccesLigne[]; tags: TagAcces[] }) {
  const [gerer, setGerer] = useState(false);
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="relative z-10 -mr-1.5 shrink-0 cible-tactile"
        onClick={() => setGerer(true)}
        aria-label={`Gérer les accès ${deNom(eleve.nom)}`}
      >
        <KeyRound strokeWidth={1.75} aria-hidden="true" />
      </Button>
      <FenetreGererAcces eleve={eleve} acces={acces} tags={tags} ouvert={gerer} onOuvertChange={setGerer} />
    </>
  );
}

// « Renvoyer le lien de connexion » sur la fiche, une fois pour l'élève (2026-11-13, à la place du menu « … » de chaque
// accès : retirer, redonner et donner à nouveau passent tous par « Gérer les accès »). L'e-mail souhaite la bienvenue
// dans son plus ancien accès ouvert.
export function BoutonRenvoyerLien({ eleve }: { eleve: Eleve }) {
  const { reinviter, enCours } = useRenvoiInvitation(eleve);
  return (
    <Button variant="outline" chargement={enCours} onClick={() => reinviter()}>
      <Mail strokeWidth={1.75} aria-hidden="true" />
      {/* Au téléphone, le libellé court laisse les deux actions de l'en-tête sur une ligne */}
      <span>
        Renvoyer le lien<span className="@max-[560px]:sr-only"> de connexion</span>
      </span>
    </Button>
  );
}

// « Gérer les accès » dans l'en-tête de la section Accès de la fiche : bouton discret, calé sur le bord droit.
export function BoutonGererAccesEleve({ eleve, acces, tags }: { eleve: Eleve; acces: AccesLigne[]; tags: TagAcces[] }) {
  const [gerer, setGerer] = useState(false);
  return (
    <>
      <Button variant="ghost" size="sm" className="-my-1.5 -mr-3.5 flex-none" onClick={() => setGerer(true)}>
        <KeyRound strokeWidth={1.75} aria-hidden="true" />
        Gérer les accès
      </Button>
      <FenetreGererAcces eleve={eleve} acces={acces} tags={tags} ouvert={gerer} onOuvertChange={setGerer} />
    </>
  );
}
