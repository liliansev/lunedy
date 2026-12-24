"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { ajouterNote } from "@/app/(eleve)/formations/notes";
import type { NoteAffichee } from "@/lib/notes";

// Notes et marque-pages d'une leçon, partagés entre le lecteur (repères de la frise et leur aperçu, bouton marque-page)
// et l'onglet Notes, sans rechargement. Un magasin par leçon, dans le navigateur seulement : Next garde les pages
// quittées dans le DOM, plusieurs leçons peuvent donc coexister. Côté serveur, chaque composant rend ses données reçues.

export type NotePartagee = NoteAffichee & { enAttente?: boolean };

type Magasin = { notes: NotePartagee[]; source: string | null; ecouteurs: Set<() => void> };

const magasins = new Map<string, Magasin>();
const VIDE: NotePartagee[] = [];

function magasin(leconId: string) {
  let m = magasins.get(leconId);
  if (!m) {
    m = { notes: VIDE, source: null, ecouteurs: new Set() };
    magasins.set(leconId, m);
  }
  return m;
}

export const trierNotes = <T extends NoteAffichee>(notes: T[]) =>
  [...notes].sort((a, b) => (a.secondes ?? Number.MAX_SAFE_INTEGER) - (b.secondes ?? Number.MAX_SAFE_INTEGER) || a.date.localeCompare(b.date));

const signature = (notes: NoteAffichee[]) => notes.map((n) => `${n.id}:${n.texte ?? ""}`).join("|");

function publier(leconId: string, notes: NotePartagee[]) {
  const m = magasin(leconId);
  m.notes = notes;
  m.source ??= "";
  for (const f of m.ecouteurs) f();
}

// Données du serveur : posées une fois, puis remplacées seulement quand le serveur envoie autre chose
// (rafraîchissement de la page) ; le lecteur et l'onglet Notes reçoivent les mêmes, la seconde pose ne fait rien.
function amorcer(leconId: string, initiales: NoteAffichee[]) {
  const m = magasin(leconId);
  const s = signature(trierNotes(initiales));
  if (m.source === s) return;
  m.source = s;
  // Une pose encore en vol (note provisoire, ou texte en attente sur une note connue) survit au rafraîchissement : sans
  // cela le repère disparaîtrait de la frise jusqu'à la réponse, ou pour de bon si le serveur la refuse entre-temps.
  const enVol = m.notes.filter((n) => n.enAttente);
  const serveur = initiales.map((n) => enVol.find((v) => v.id === n.id) ?? n);
  const provisoires = enVol.filter((v) => !initiales.some((n) => n.id === v.id));
  publier(leconId, trierNotes([...serveur, ...provisoires]));
}

export function modifierNotes(leconId: string, changer: (avant: NotePartagee[]) => NotePartagee[]) {
  publier(leconId, trierNotes(changer(magasin(leconId).notes)));
}

// Notes de la leçon, tenues à jour. `initiales` (données du serveur) amorce le magasin.
export function useNotesPartagees(leconId: string, initiales?: NoteAffichee[]) {
  const [depart] = useState<NotePartagee[]>(() => trierNotes(initiales ?? VIDE));
  const abonner = useCallback(
    (f: () => void) => {
      const m = magasin(leconId);
      m.ecouteurs.add(f);
      return () => void m.ecouteurs.delete(f);
    },
    [leconId],
  );
  const lire = useCallback(() => {
    const m = magasins.get(leconId);
    return m && m.source !== null ? m.notes : depart;
  }, [leconId, depart]);
  useEffect(() => {
    if (initiales) amorcer(leconId, initiales);
  }, [leconId, initiales]);
  return useSyncExternalStore(abonner, lire, () => depart);
}

type Issue = { ok: true; note: NoteAffichee } | { ok: false; erreur: string };

// Pose une note ou un marque-page : peint tout de suite (atténué « Envoi… »), confirmé ou retiré selon le serveur.
export async function poserNote(leconId: string, texte: string, secondes: number | null): Promise<Issue> {
  const provisoire: NotePartagee = { id: `provisoire-${crypto.randomUUID()}`, texte: texte || null, secondes, date: new Date().toISOString(), enAttente: true };
  // Un texte posé sur un marque-page existant le complète (même règle que le serveur, à moins de 2 s).
  const complete =
    texte && secondes !== null ? magasin(leconId).notes.find((n) => !n.texte && n.secondes !== null && Math.abs(n.secondes - secondes) < 2) : undefined;
  modifierNotes(leconId, (avant) => (complete ? avant.map((n) => (n.id === complete.id ? { ...n, texte, enAttente: true } : n)) : [...avant, provisoire]));
  const annuler = () =>
    modifierNotes(leconId, (avant) => (complete ? avant.map((n) => (n.id === complete.id ? complete : n)) : avant.filter((n) => n.id !== provisoire.id)));
  try {
    const r = await ajouterNote({ leconId, texte, secondes });
    if (!r.ok) {
      annuler();
      return { ok: false, erreur: r.erreur };
    }
    const { note, remplace } = r.donnees;
    modifierNotes(leconId, (avant) => [...avant.filter((n) => n.id !== provisoire.id && n.id !== remplace && n.id !== note.id), note]);
    return { ok: true, note };
  } catch (e) {
    console.error(e);
    annuler();
    return { ok: false, erreur: "La note n’a pas été enregistrée. Vérifiez votre connexion puis réessayez." };
  }
}

// Repère déjà posé à moins de 2 s de cet instant (même règle que le serveur).
export const repereProche = (leconId: string, secondes: number) =>
  magasin(leconId).notes.find((n) => n.secondes !== null && Math.abs(n.secondes - secondes) < 2);
