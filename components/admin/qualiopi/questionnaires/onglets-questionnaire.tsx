"use client";

import { type ReactNode, useState } from "react";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";

export type Onglet = "questions" | "resultats";

// Onglets « Questions » et « Résultats » d'un questionnaire. Les deux panneaux sont rendus par le serveur ; changer
// d'onglet écrit ?onglet= dans l'adresse sans aller-retour (history.replaceState), pour qu'un rechargement y revienne.
// Les filtres des résultats sont des liens qui portent déjà ?onglet=resultats. L'éditeur reste monté : une saisie en
// cours survit à un passage par les résultats.
export function OngletsQuestionnaire({
  initial,
  questions,
  resultats,
  compte,
}: {
  initial: Onglet;
  questions: ReactNode;
  resultats: ReactNode;
  compte: string;
}) {
  const [onglet, setOnglet] = useState<Onglet>(initial);

  function choisir(valeur: Onglet) {
    setOnglet(valeur);
    const url = new URL(window.location.href);
    if (valeur === "questions") {
      url.searchParams.delete("onglet");
    } else url.searchParams.set("onglet", valeur);
    window.history.replaceState(window.history.state, "", url);
  }

  return (
    <Tabs<Onglet> value={onglet} onValueChange={(v) => v && choisir(v)} className="gap-5">
      <TabsList aria-label="Questionnaire">
        <TabsTab value="questions">Questions</TabsTab>
        <TabsTab value="resultats">
          <span className="grid *:col-start-1 *:row-start-1">
            <span aria-hidden="true" className="invisible font-semibold">
              Résultats
            </span>
            <span>Résultats</span>
          </span>
          {/* Pas de chiffre à côté du libellé (2026-12-10) : lecteurs d'écran seulement */}
          <span className="sr-only"> ({compte})</span>
        </TabsTab>
      </TabsList>
      <TabsPanel value="questions" keepMounted>
        {questions}
      </TabsPanel>
      <TabsPanel value="resultats">{resultats}</TabsPanel>
    </Tabs>
  );
}
