"use client";

import { startTransition, useCallback, useEffect, useOptimistic, useRef, useState } from "react";
import { toast } from "@ui-sdk/react/toast";
import { enregistrerSyntheseAction, type IssueNote, noterCritereAction } from "@/app/(jury)/jury/actions";
import { quand } from "@/components/jury/format-jury";
import { echecAction } from "@/lib/action-echouee";
import type { ValeurNote } from "@/lib/qualiopi/jury/calcul";
import { FINE } from "@/lib/typographie";

// Enregistrement des notes d'une grille, optimiste : - un clic sur une note se peint tout de suite (useOptimistic dans
// une transition) ; le serveur répond ensuite. Accepté : la note devient celle de l'état de base. Refusé ou en échec :
// la transition se termine sans rien changer à la base, l'affichage revient seul à la valeur d'avant, et un toast le
// dit ; - chaque critère a sa file d'envois (un envoi part quand le précédent a répondu : jamais de réponses dans le
// désordre) et sa version, tenue dans une ref, mise à jour à chaque réponse ; - conflit (un autre juré a écrit ce
// critère entre-temps) : la note du serveur est adoptée, le toast dit qui et quand, et les envois encore en file pour
// ce critère sont abandonnés (ils partaient d'une version dépassée). Observation et synthèse en cours de saisie : leur
// champ décide (components/jury/texte-enregistre.tsx) ; - grille figée par la signature d'un autre juré : `surFige`
// (bandeau « Grille signée »), plus rien ne s'enregistre. La synthèse passe par la même mécanique, sous la clé
// CLE_SYNTHESE, avec sa propre version.

export type NoteClient = { valeur: ValeurNote | null; observation: string; version: number; parNom: string | null; parMoi: boolean; majLe: string | null };
export const NOTE_VIDE: NoteClient = { valeur: null, observation: "", version: 0, parNom: null, parMoi: false, majLe: null };

export type IssueEnvoi =
  | { ok: true }
  | { ok: false; raison: "conflit"; courant: NoteClient }
  | { ok: false; raison: "fige" | "erreur"; message: string }
  // Abandonné : un conflit sur ce critère est arrivé avant son départ
  | { ok: false; raison: "annule" };

// Ce qu'un champ de texte (observation, synthèse) inscrit auprès du hook : `vider` enregistre son brouillon tout de suite
// (avant la signature) et dit s'il est bien enregistré ; `adopter` reçoit la valeur du serveur après un conflit.
export type Abonnement = { vider: () => Promise<boolean>; adopter: (courant: NoteClient) => void };

export const CLE_SYNTHESE = "__synthese";

type Courant = Extract<IssueNote, { code: "conflit" }>["courant"];

const versNoteClient = (n: Courant, moiId: string): NoteClient => ({
  valeur: n.valeur,
  observation: n.observation ?? "",
  version: n.version,
  parNom: n.parNom,
  parMoi: n.parId === moiId,
  majLe: new Date(n.majLe).toISOString(),
});

export function useNotesOptimistes({
  passageId,
  initiales,
  versionSynthese,
  moi,
  surFige,
}: {
  passageId: string;
  initiales: Record<string, NoteClient>;
  versionSynthese: number;
  moi: { id: string; nom: string };
  // Stable (un setState) : appelé quand le serveur répond que la grille est figée
  surFige: () => void;
}) {
  const [notes, setNotes] = useState(initiales);
  const [vues, appliquer] = useOptimistic(notes, (etat: Record<string, NoteClient>, m: { critereId: string; valeur: ValeurNote }) => ({
    ...etat,
    [m.critereId]: { ...(etat[m.critereId] ?? NOTE_VIDE), valeur: m.valeur },
  }));
  const versions = useRef<Map<string, number> | null>(null);
  const files = useRef(new Map<string, Promise<unknown>>());
  const generations = useRef(new Map<string, number>());
  const abonnements = useRef(new Map<string, Abonnement>());

  // Page quittée alors qu'une note part encore : le navigateur demande confirmation
  const enRoute = useRef(0);
  useEffect(() => {
    const retenir = (e: BeforeUnloadEvent) => {
      if (enRoute.current > 0) e.preventDefault();
    };
    window.addEventListener("beforeunload", retenir);
    return () => window.removeEventListener("beforeunload", retenir);
  }, []);

  const versionDe = useCallback(
    (cle: string) => {
      versions.current ??= new Map([...Object.entries(initiales).map(([id, n]) => [id, n.version] as const), [CLE_SYNTHESE, versionSynthese]]);
      return versions.current.get(cle) ?? 0;
    },
    [initiales, versionSynthese],
  );
  const poserVersion = useCallback(
    (cle: string, version: number) => {
      versionDe(cle);
      versions.current?.set(cle, version);
    },
    [versionDe],
  );

  const enfiler = useCallback(
    (cle: string, appel: (versionAttendue: number) => Promise<IssueNote>, surSucces: (version: number, majLe: string) => void): Promise<IssueEnvoi> => {
      const generation = generations.current.get(cle) ?? 0;
      const precedent = files.current.get(cle) ?? Promise.resolve();
      const envoi = precedent.then(async (): Promise<IssueEnvoi> => {
        if ((generations.current.get(cle) ?? 0) !== generation) return { ok: false, raison: "annule" };
        let r: IssueNote;
        try {
          r = await appel(versionDe(cle));
        } catch (erreur) {
          return { ok: false, raison: "erreur", message: echecAction("jury, notation", erreur) };
        }
        if (r.ok) {
          poserVersion(cle, r.version);
          surSucces(r.version, r.majLe);
          return { ok: true };
        }
        if (r.code === "conflit") {
          generations.current.set(cle, generation + 1);
          poserVersion(cle, r.courant.version);
          const courant = versNoteClient(r.courant, moi.id);
          if (cle !== CLE_SYNTHESE) startTransition(() => setNotes((avant) => ({ ...avant, [cle]: courant })));
          abonnements.current.get(cle)?.adopter(courant);
          return { ok: false, raison: "conflit", courant };
        }
        if (r.code === "fige") {
          surFige();
          return { ok: false, raison: "fige", message: r.erreur };
        }
        return { ok: false, raison: "erreur", message: r.erreur };
      });
      enRoute.current += 1;
      files.current.set(
        cle,
        envoi
          .catch(() => undefined)
          .finally(() => {
            enRoute.current -= 1;
          }),
      );
      return envoi;
    },
    [moi.id, poserVersion, surFige, versionDe],
  );

  const enregistrer = useCallback(
    (critereId: string, patch: { valeur: ValeurNote; observation?: never } | { observation: string; valeur?: never }) =>
      enfiler(
        critereId,
        (versionAttendue) => noterCritereAction({ passageId, critereId, ...patch, versionAttendue }),
        (version, majLe) =>
          startTransition(() =>
            setNotes((avant) => ({
              ...avant,
              [critereId]: {
                ...(avant[critereId] ?? NOTE_VIDE),
                ...(patch.valeur !== undefined ? { valeur: patch.valeur } : { observation: patch.observation.trim() }),
                version,
                parNom: moi.nom,
                parMoi: true,
                majLe,
              },
            })),
          ),
      ),
    [enfiler, moi.nom, passageId],
  );

  // Note d'un critère : peinte tout de suite, revient seule en arrière si le serveur la refuse. `libelle` nomme le
  // critère dans les toasts (« C2, critère 1 »).
  const noter = useCallback(
    (critereId: string, valeur: ValeurNote, libelle: string) => {
      startTransition(async () => {
        appliquer({ critereId, valeur });
        const r = await enregistrer(critereId, { valeur });
        if (r.ok || r.raison === "annule" || r.raison === "fige") return;
        if (r.raison === "conflit") {
          const moment = r.courant.majLe ? ` ${quand(r.courant.majLe)}` : "";
          const titre = r.courant.parMoi ? `Modifiée dans un autre onglet${moment}` : `Modifiée par ${r.courant.parNom ?? "un autre juré"}${moment}`;
          toast.info(titre, { description: `${libelle}${FINE}: cette note est reprise ici.` });
          return;
        }
        toast.error(`${libelle}${FINE}: note non enregistrée.`, { description: r.message });
      });
    },
    [appliquer, enregistrer],
  );

  const enregistrerObservation = useCallback((critereId: string, texte: string) => enregistrer(critereId, { observation: texte }), [enregistrer]);

  const enregistrerSynthese = useCallback(
    (texte: string) =>
      enfiler(
        CLE_SYNTHESE,
        (versionAttendue) => enregistrerSyntheseAction({ passageId, texte, versionAttendue }),
        () => undefined,
      ),
    [enfiler, passageId],
  );

  // Un champ de texte s'inscrit au montage et se retire au démontage
  const inscrire = useCallback((cle: string, abonnement: Abonnement) => {
    abonnements.current.set(cle, abonnement);
    return () => {
      if (abonnements.current.get(cle) === abonnement) abonnements.current.delete(cle);
    };
  }, []);

  // Avant la signature : brouillons des champs de texte enregistrés, files vidées. Faux si un brouillon n'a pas pu
  // l'être. Une note refusée n'y compte pas : l'affichage est déjà revenu à la note enregistrée.
  const vider = useCallback(async () => {
    const champs = await Promise.all([...abonnements.current.values()].map((a) => a.vider()));
    await Promise.all([...files.current.values()]);
    return champs.every(Boolean);
  }, []);

  return { notes: vues, noter, enregistrerObservation, enregistrerSynthese, inscrire, vider };
}
