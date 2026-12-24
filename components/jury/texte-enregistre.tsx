"use client";

import { Check, RotateCw, TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Button, Textarea } from "@/components/admin/controles";
import { Etat } from "@/components/etat";
import { quand } from "@/components/jury/format-jury";
import { texteOuNull } from "@/components/jury/regles";
import type { Abonnement, IssueEnvoi, NoteClient } from "@/components/jury/use-note-optimiste";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { FINE, guillemets } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Champ de texte de la grille (observation d'un critère, synthèse du jury), enregistré seul : 800 ms après la dernière
// frappe et à la sortie du champ, avec un état lisible (« Enregistrement… », « Enregistrée », « Non enregistrée »).
// Le brouillon reste dans le champ tant qu'il n'est pas enregistré. Quand un autre juré a écrit le même texte entre-temps
// (conflit) :
// - champ sans modification en cours : son texte remplace celui du champ ;
// - modification en cours : le brouillon reste, son texte s'affiche dessous, et le juré choisit (« Garder le mien »,
//   qui l'enregistre par-dessus en connaissance de cause, ou « Reprendre le sien »).

const DELAI_MS = 800;
const DUREE_ENREGISTRE_MS = 3000;

type EtatChamp = "repos" | "enregistrement" | "enregistre" | "erreur" | "conflit";
// `auteur` : début de la phrase (« Lucie Morel a modifié ce texte », « Ce texte a été modifié dans un autre onglet »)
type Conflit = { texte: string; auteur: string; majLe: string | null };

const egaux = (a: string, b: string) => (texteOuNull(a) ?? "") === (texteOuNull(b) ?? "");

export function TexteEnregistre({
  cle,
  libelle,
  valeurInitiale,
  enregistrer,
  inscrire,
  lectureSeule,
  maxLength,
  aujourdhui,
  vide,
  surChangement,
  focus,
  className,
  ...aria
}: {
  cle: string;
  // Libellé visible au-dessus d'un champ facultatif
  libelle?: string;
  valeurInitiale: string;
  enregistrer: (texte: string) => Promise<IssueEnvoi>;
  inscrire: (cle: string, abonnement: Abonnement) => () => void;
  lectureSeule: boolean;
  maxLength: number;
  // Jour de Paris lu sur le serveur (« 2026-11-19 »), pour écrire « à 10:42 » ou « le 12 nov. à 10:42 »
  aujourdhui: string;
  // Lecture seule et texte vide : ce qui s'affiche (rien par défaut)
  vide?: string;
  // Chaque saisie (la synthèse dit à la signature si elle est vide)
  surChangement?: (texte: string) => void;
  // Champ ouvert à la demande : le curseur y va
  focus?: boolean;
  className?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
}) {
  const id = useId();
  const [texte, setTexte] = useState(valeurInitiale);
  const [etat, setEtat] = useState<EtatChamp>("repos");
  const [erreur, setErreur] = useState<string | null>(null);
  const [conflit, setConflit] = useState<Conflit | null>(null);
  // Valeurs lues par les envois (asynchrones) : le dernier texte saisi, le dernier texte connu du serveur
  const brouillon = useRef(valeurInitiale);
  const enregistre = useRef(valeurInitiale);
  const conflitActif = useRef(false);
  const minuterie = useRef<number | undefined>(undefined);
  const minuterieRepos = useRef<number | undefined>(undefined);
  // Lu par `adopter` (rappelé hors rendu) : la dernière fonction reçue
  const surChangementRef = useRef(surChangement);
  useEffect(() => {
    surChangementRef.current = surChangement;
  }, [surChangement]);

  // Enregistre le brouillon s'il diffère du texte connu du serveur. Vrai une fois enregistré (ou rien à enregistrer).
  const envoyer = useCallback(async (): Promise<boolean> => {
    window.clearTimeout(minuterie.current);
    // Quelques tours au plus : le juré a continué d'écrire pendant l'envoi, ou un conflit venu de la note du critère
    // (texte inchangé ailleurs) a seulement rafraîchi la version
    for (let tour = 0; tour < 4; tour++) {
      if (conflitActif.current) return false;
      const envoye = brouillon.current;
      if (egaux(envoye, enregistre.current)) {
        setEtat((e) => (e === "enregistrement" ? "repos" : e));
        return true;
      }
      setEtat("enregistrement");
      setErreur(null);
      const r = await enregistrer(envoye);
      if (r.ok) {
        enregistre.current = envoye;
        if (!egaux(brouillon.current, envoye)) continue;
        setEtat("enregistre");
        window.clearTimeout(minuterieRepos.current);
        minuterieRepos.current = window.setTimeout(() => setEtat((e) => (e === "enregistre" ? "repos" : e)), DUREE_ENREGISTRE_MS);
        return true;
      }
      if (r.raison === "conflit" || r.raison === "annule") continue;
      if (r.raison === "fige") {
        setEtat("repos");
        return false;
      }
      setEtat("erreur");
      setErreur(r.message);
      return false;
    }
    return egaux(brouillon.current, enregistre.current);
  }, [enregistrer]);

  // Valeur du serveur après un conflit (sur ce critère ou cette synthèse)
  const adopter = useCallback((courant: NoteClient) => {
    const serveur = courant.observation;
    const ancien = enregistre.current;
    enregistre.current = serveur;
    // Le texte n'a pas changé ailleurs : rien à montrer
    if (egaux(serveur, ancien)) return;
    // Même texte de part et d'autre, ou champ sans modification en cours : celui du serveur s'affiche
    if (egaux(brouillon.current, serveur) || egaux(brouillon.current, ancien)) {
      brouillon.current = serveur;
      setTexte(serveur);
      surChangementRef.current?.(serveur);
      setEtat("repos");
      return;
    }
    conflitActif.current = true;
    setConflit({
      texte: serveur,
      auteur: courant.parMoi ? "Ce texte a été modifié dans un autre onglet" : `${courant.parNom ?? "Un autre juré"} a modifié ce texte`,
      majLe: courant.majLe,
    });
    setEtat("conflit");
  }, []);

  useEffect(() => inscrire(cle, { vider: () => envoyer(), adopter }), [adopter, cle, envoyer, inscrire]);
  useEffect(
    () => () => {
      window.clearTimeout(minuterie.current);
      window.clearTimeout(minuterieRepos.current);
    },
    [],
  );

  function changer(valeur: string) {
    setTexte(valeur);
    surChangement?.(valeur);
    brouillon.current = valeur;
    if (etat === "enregistre" || etat === "erreur") setEtat("repos");
    window.clearTimeout(minuterie.current);
    minuterie.current = window.setTimeout(() => void envoyer().catch((e: unknown) => console.error("[jury] texte non enregistré", e)), DELAI_MS);
  }

  function garderLeMien() {
    conflitActif.current = false;
    setConflit(null);
    void envoyer().catch((e: unknown) => console.error("[jury] texte non enregistré", e));
  }

  function reprendreLeSien() {
    if (!conflit) return;
    conflitActif.current = false;
    brouillon.current = conflit.texte;
    enregistre.current = conflit.texte;
    setTexte(conflit.texte);
    surChangement?.(conflit.texte);
    setConflit(null);
    setEtat("repos");
  }

  if (lectureSeule) {
    if (texteOuNull(texte)) return <p className={cn("max-w-texte text-sm whitespace-pre-line text-ink-2", className)}>{texte}</p>;
    return vide ? <p className={cn("texte-meta text-ink-3", className)}>{vide}</p> : null;
  }

  return (
    <div className={cn("grid gap-1.5", className)}>
      {libelle ? (
        <label htmlFor={id} className="texte-meta w-fit text-ink-3">
          {libelle} (facultatif)
        </label>
      ) : null}
      <Textarea
        id={id}
        value={texte}
        rows={1}
        autoFocus={focus}
        maxLength={maxLength}
        onChange={(e) => changer(e.target.value)}
        onBlur={() => void envoyer().catch((e: unknown) => console.error("[jury] texte non enregistré", e))}
        className="max-h-72"
        {...aria}
      />
      {etat === "enregistrement" ? <p className="texte-meta text-ink-3">Enregistrement…</p> : null}
      {etat === "enregistre" ? (
        <p className="texte-meta inline-flex items-center gap-1.5 text-ink-3">
          <Check className="size-3.5 text-success-text" strokeWidth={2} aria-hidden="true" />
          Enregistrée
        </p>
      ) : null}
      {etat === "erreur" ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Etat ton="erreur" detail={erreur ?? undefined}>
            Non enregistrée
          </Etat>
          <Button type="button" variant="ghost" size="sm" onClick={() => void envoyer().catch((e: unknown) => console.error("[jury] texte non enregistré", e))}>
            <RotateCw strokeWidth={1.75} aria-hidden="true" />
            Réessayer
          </Button>
        </div>
      ) : null}
      {conflit ? (
        <Alert variant="attention">
          <TriangleAlert strokeWidth={1.75} aria-hidden="true" />
          <AlertDescription className="grid gap-2">
            <p>
              {conflit.auteur}
              {conflit.majLe ? ` ${quand(conflit.majLe, aujourdhui)}` : ""}
              {FINE}: {texteOuNull(conflit.texte) ? guillemets(conflit.texte.trim()) : "texte effacé"}
            </p>
            <span className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" onClick={garderLeMien}>
                Garder le mien
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={reprendreLeSien}>
                Reprendre le sien
              </Button>
            </span>
          </AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
