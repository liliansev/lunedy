import { Bulle, Calendrier, Espace, Sceau } from "@/components/icones";
import { LigneLien, TuileIcone } from "@/components/eleve/liste";
import { PastilleFormation } from "@/components/eleve/pastille-formation";
import { etatDeLAcces, texteTerminee } from "@/components/eleve/etat-acces";
import { dateCourte, heure } from "@/components/eleve/format";
import { Etat } from "@/components/etat";
import { Progress, ProgressIndicator, ProgressTrack } from "@/components/ui/progress";
import type { FormationEleve, ProchaineEtape } from "@/lib/catalogue";
import { ilYa } from "@/lib/date-relative";
import type { CarteEspace } from "@/lib/espace-offre";
import type { EvenementAffiche } from "@/lib/evenements";
import type { Nouveaute } from "@/lib/nouveautes";
import { INSECABLE, pourcentage } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Liste « Mes formations » de l'accueil : une ligne par formation, espace ou Lab, toute la ligne mène à sa page. Pas de
// bouton dans les lignes : l'action principale de la page est l'affiche « Reprendre », au-dessus. Repasse du 2026-12-10
// (« améliore », « un peu fade ») : le gabarit commun des listes de l'espace élève (components/eleve/liste.tsx), la
// pastille de chaque formation à gauche (icône sur tuile pour le Lab, un espace, une nouveauté) et une seconde ligne
// qui dit la suite : l'exception (accès terminé, formation finie, fin d'accès proche, module pas encore ouvert), sinon
// la prochaine leçon.

function Avancee({ valeur, eteinte = false }: { valeur: number; eteinte?: boolean }) {
  return (
    <span className="flex items-center gap-3" aria-hidden="true">
      <Progress value={valeur} taille="fine" className="hidden w-28 @min-[640px]:block">
        <ProgressTrack>
          <ProgressIndicator className={eteinte ? "bg-ink-3" : undefined} />
        </ProgressTrack>
      </Progress>
      <span className={cn("donnee w-10 text-right", eteinte ? "text-ink-3" : "text-ink-2")}>{pourcentage(valeur)}</span>
    </span>
  );
}

export function LigneFormation({ formation, prochaine }: { formation: FormationEleve; prochaine: ProchaineEtape | null }) {
  const fermee = formation.acces.etat === "termine";
  const valeur = formation.totalLecons ? Math.round((formation.terminees / formation.totalLecons) * 100) : 0;
  const finie = formation.totalLecons > 0 && formation.terminees === formation.totalLecons;
  const acces = etatDeLAcces(formation.acces);
  const sous = fermee ? (
    <Etat ton={acces.ton}>{acces.texte}</Etat>
  ) : finie ? (
    <Etat ton="succes">{texteTerminee(formation.termineeLe)}</Etat>
  ) : acces.ton === "attention" ? (
    <Etat ton="attention">{acces.texte}</Etat>
  ) : prochaine && "ouvreLe" in prochaine ? (
    `Prochain module le ${dateCourte(prochaine.ouvreLe)}`
  ) : prochaine ? (
    <span className="block truncate">
      {formation.terminees ? "À suivre" : "Pour commencer"}
      {`${INSECABLE}: `}
      {prochaine.lecon.titre}
    </span>
  ) : null;
  const lu = [formation.titre, fermee ? acces.texte : finie ? texteTerminee(formation.termineeLe) : `${pourcentage(valeur)} terminé`].join(", ");
  return (
    <LigneLien
      href={`/formations/${formation.slug}`}
      visuel={<PastilleFormation titre={formation.titre} motTitre={formation.motTitre} couleur={fermee ? null : formation.couleur} terminee={finie} />}
      titre={formation.titre}
      sous={sous}
      eteinte={fermee}
      nom={lu}
      droite={fermee && !formation.terminees ? null : <Avancee valeur={valeur} eteinte={fermee} />}
    />
  );
}

// « Depuis votre dernière visite » : une réponse à une question de l'élève, un livrable corrigé. Le titre dit ce qui est
// arrivé, la seconde ligne où ; la date relative à droite (dès 640 px). La ligne mène à la réponse ou à la correction.
export function LigneNouveaute({ nouveaute: n, maintenant }: { nouveaute: Nouveaute; maintenant: Date }) {
  const titre =
    n.genre === "correction" ? "Votre livrable est corrigé" : n.equipe ? "L’équipe a répondu à votre question" : "Un élève a répondu à votre question";
  const quand = ilYa(n.date, maintenant);
  return (
    <LigneLien
      href={n.href}
      visuel={<TuileIcone>{n.genre === "correction" ? <Sceau /> : <Bulle />}</TuileIcone>}
      titre={titre}
      sous={n.lecon}
      nom={`${titre}, ${n.lecon}, ${quand}`}
      droite={<span className="texte-meta hidden whitespace-nowrap text-ink-3 @min-[640px]:block">{quand}</span>}
    />
  );
}

export function LigneLab({ direct, prochain }: { direct: EvenementAffiche | null; prochain: EvenementAffiche | null }) {
  const sous = direct ? (
    <Etat ton="direct">
      En direct{`${INSECABLE}: `}
      {direct.titre}
    </Etat>
  ) : prochain ? (
    `Prochain live le ${dateCourte(prochain.debut)} à ${heure(prochain.debut)}`
  ) : (
    "Lives et rediffusions"
  );
  return (
    <LigneLien
      href="/evenements"
      visuel={
        <TuileIcone>
          <Calendrier />
        </TuileIcone>
      }
      titre="Le Lab"
      sous={sous}
    />
  );
}

export function LigneEspace({ carte }: { carte: CarteEspace }) {
  const { live, sujet } = carte;
  const sous = live?.direct ? (
    <Etat ton="direct">
      En direct{`${INSECABLE}: `}
      {live.titre}
    </Etat>
  ) : sujet?.etat === "a_deposer" || sujet?.etat === "a_revoir" ? (
    <Etat ton="attention">{sujet.etat === "a_deposer" ? "Sujet à déposer" : "Sujet à revoir"}</Etat>
  ) : live ? (
    `Prochain live le ${dateCourte(live.debut)} à ${heure(live.debut)}`
  ) : null;
  return (
    <LigneLien
      href={carte.href}
      visuel={
        <TuileIcone matiere="orange">
          <Espace />
        </TuileIcone>
      }
      titre={carte.nom}
      sous={sous}
    />
  );
}
