import type { TonEtat } from "@/components/etat";
import { dateCourte } from "@/components/eleve/format";
import type { AccesFormation } from "@/lib/catalogue";
import { dateInsecable } from "@/lib/typographie";

const JOUR = 86_400_000;

// Accès terminé dont on sait qu'il a été retiré (remboursement, retrait à la main) : `retire` à vrai. lib/catalogue.ts
// ne le dit pas encore ; sans lui, une fin d'accès se lit comme une fin normale.
type AccesLu = AccesFormation | { etat: "termine"; le: Date | null; retire?: boolean };

// État de l'accès en un mot et un ton (maquette v5, pied de carte : « Accès à vie », « Accès terminé le 30 sept. »).
// Un accès qui se ferme dans moins de 30 jours passe en attention. Une fin d'accès normale est neutre (la progression
// reste, rien n'est en échec) ; le rouge est réservé à un accès retiré. Le jour et son mois ne se séparent pas.
export function etatDeLAcces(acces: AccesLu, maintenant = new Date()): { ton: TonEtat; texte: string } {
  const date = (d: Date) => dateInsecable(dateCourte(d, maintenant));
  switch (acces.etat) {
    case "a_vie":
      return { ton: "succes", texte: "Accès à vie" };
    case "abonnement":
      return { ton: "succes", texte: "Abonnement actif" };
    case "jusquau":
      return {
        ton: acces.fin.getTime() - maintenant.getTime() < 30 * JOUR ? "attention" : "succes",
        texte: `Accès jusqu’au ${date(acces.fin)}`,
      };
    case "termine": {
      const retire = "retire" in acces && acces.retire === true;
      const mot = retire ? "Accès retiré" : "Accès terminé";
      return { ton: retire ? "erreur" : "neutre", texte: acces.le ? `${mot} le ${date(acces.le)}` : mot };
    }
  }
}

// Formation finie : « Terminée le 2 oct. » (date de la dernière leçon terminée).
export const texteTerminee = (le: Date | null, maintenant = new Date()) => (le ? `Terminée le ${dateInsecable(dateCourte(le, maintenant))}` : "Terminée");
