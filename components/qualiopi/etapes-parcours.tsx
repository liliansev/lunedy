import { ArrowRight, Check, Clock, Download } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Etat } from "@/components/etat";
import { Signature } from "@/components/icones";
import { actionEtape, detailEtape, detailPassage, horaireCreneau, metaSession, STATUTS, TITRES_ETAPE } from "@/components/qualiopi/textes-parcours";
import { RejoindreCreneau } from "@/components/qualiopi/rejoindre-creneau";
import { buttonVariants } from "@/components/ui/button";
import { cardVariants } from "@/components/ui/card";
import type { CreneauParcours, Etape, EtatEtape, EtatPassage, ParcoursInscription } from "@/lib/qualiopi/parcours";
import { FINE, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Parcours d'une inscription (page /parcours) : une carte par session, l'en-tête (formation, session, état), le bouton
// de la prochaine étape juste dessous (au téléphone, un créneau à signer ne doit pas attendre sous neuf étapes), puis la
// liste des étapes dans l'ordre (repère d'état, titre, détail ; une étape qui s'ouvre se presse sur toute la ligne). Repères : coche pleine (faite), cercle vide (à faire), horloge (pas encore ouverte) ;
// l'état se dit aussi en toutes lettres pour les lecteurs d'écran.

const LIBELLES_DOCUMENT: Record<NonNullable<Etape["documents"]>[number]["cle"], string> = {
  certificat: "Certificat de réalisation",
  attestation: "Attestation de fin de formation",
  convocation: "Convocation",
  contrat: "Contrat de formation",
  contrat_a_signer: "Contrat à signer",
  grille: "Grille d’évaluation",
};

const LU: Record<EtatEtape, string> = { faite: "Fait", a_faire: "À faire", fermee: "Pas encore ouvert" };

function Repere({ etat }: { etat: EtatEtape | CreneauParcours["etat"] }) {
  if (etat === "faite" || etat === "signe")
    return (
      <span className="grid size-6 flex-none place-items-center rounded-full bg-primary text-primary-foreground" aria-hidden="true">
        <Check className="size-3.5" strokeWidth={2.5} />
      </span>
    );
  if (etat === "fermee" || etat === "a_venir")
    return (
      <span className="grid size-6 flex-none place-items-center rounded-full bg-accent-soft text-ink-3" aria-hidden="true">
        <Clock className="size-3.5" strokeWidth={1.75} />
      </span>
    );
  if (etat === "manque")
    return <span className="grid size-6 flex-none place-items-center rounded-full border-[1.5px] border-dashed border-ink-3" aria-hidden="true" />;
  return <span className="size-6 flex-none rounded-full border-[1.5px] border-control-line bg-surface" aria-hidden="true" />;
}

const LIGNE = "grid grid-cols-[24px_minmax(0,1fr)_auto] items-center gap-3 py-3";
const LIGNE_LIEN = "anneau-dedans -mx-2 rounded-[10px] px-2 transition-colors duration-150 hover:bg-hover active:bg-hover";

function Ligne({
  etat,
  titre,
  detail,
  href,
  lu,
}: {
  etat: EtatEtape | CreneauParcours["etat"];
  titre: ReactNode;
  detail: ReactNode;
  href?: string | null;
  lu: string;
}) {
  const contenu = (
    <>
      <Repere etat={etat} />
      <span className="grid min-w-0 gap-0.5">
        <span className={cn("text-[0.9375rem] leading-snug font-semibold", etat === "fermee" || etat === "a_venir" ? "text-ink-2" : "text-ink")}>
          {titre}
          <span className="sr-only">{`${FINE}: ${lu}`}</span>
        </span>
        <span className="texte-meta text-pretty text-ink-3">{detail}</span>
      </span>
      {href ? <ArrowRight data-fleche className="size-4 text-ink-3" strokeWidth={1.75} aria-hidden="true" /> : <span />}
    </>
  );
  return href ? (
    <Link href={href} className={cn(LIGNE, LIGNE_LIEN)}>
      {contenu}
    </Link>
  ) : (
    <div className={LIGNE}>{contenu}</div>
  );
}

const LU_CRENEAU: Record<CreneauParcours["etat"], string> = { signe: "Signé", a_signer: "À signer", a_venir: "À venir", manque: "Non signé" };

// Passages d'épreuve : mêmes repères que les créneaux (horloge tant que rien n'est à faire, cercle vide pour un résultat
// à signer, coche une fois signé, cercle pointillé pour une absence)
const REPERE_PASSAGE: Record<EtatPassage, CreneauParcours["etat"]> = {
  a_planifier: "a_venir",
  a_venir: "a_venir",
  resultat_attendu: "a_venir",
  a_signer: "a_signer",
  signe: "signe",
  absent: "manque",
};
const LU_PASSAGE: Record<EtatPassage, string> = {
  a_planifier: "Date à venir",
  a_venir: "À venir",
  resultat_attendu: "Résultat à venir",
  a_signer: "À signer",
  signe: "Signé",
  absent: "Absent",
};

function detailCreneau(c: CreneauParcours) {
  const quoi = c.intitule ? typographie(c.intitule) : null;
  const etat = c.etat === "signe" ? "Signé" : c.etat === "a_signer" ? "À signer maintenant" : c.etat === "manque" ? "Non signé" : "À venir";
  return [quoi, etat].filter(Boolean).join(" · ");
}

function EtapeParcours({ etape, statut }: { etape: Etape; statut: ParcoursInscription["statut"] }) {
  const titre =
    etape.cle === "documents" && statut === "ABANDON"
      ? "Certificat de réalisation"
      : etape.cle === "accueil" && !etape.href
        ? "Documents d’inscription"
        : TITRES_ETAPE[etape.cle];
  // Plusieurs épreuves : une ligne par passage sous l'étape ; une seule : l'étape mène à son passage
  const passages = etape.passages && etape.passages.length > 1 ? etape.passages : null;
  // Émargement clos sans une seule signature : pas de coche (rien n'a été signé), le repère pointillé de ses créneaux manqués.
  const rienSigne = etape.cle === "emargement" && etape.etat === "faite" && !!etape.creneaux?.length && !etape.creneaux.some((c) => c.etat === "signe");
  return (
    <li className="border-t border-line first:border-t-0">
      <Ligne
        etat={rienSigne ? "manque" : etape.etat}
        titre={titre}
        detail={detailEtape(etape, statut)}
        href={etape.cle === "emargement" || passages ? null : etape.href}
        lu={rienSigne ? LU_CRENEAU.manque : LU[etape.etat]}
      />
      {passages ? (
        <ul className="grid pb-2 pl-9" aria-label="Épreuves de certification">
          {passages.map((p) => (
            <li key={p.id}>
              <Ligne
                etat={REPERE_PASSAGE[p.etat]}
                titre={<span className="font-medium">{typographie(p.titre)}</span>}
                detail={detailPassage(p)}
                href={p.href}
                lu={LU_PASSAGE[p.etat]}
              />
            </li>
          ))}
        </ul>
      ) : null}
      {etape.creneaux?.length ? (
        <ul className="grid pb-2 pl-9" aria-label="Créneaux à émarger">
          {etape.creneaux.map((c) => (
            <li key={c.id}>
              <Ligne
                etat={c.etat}
                titre={<span className="font-medium">{horaireCreneau(c)}</span>}
                detail={detailCreneau(c)}
                href={c.etat === "a_venir" ? null : c.href}
                lu={LU_CRENEAU[c.etat]}
              />
              <RejoindreCreneau creneau={c} className="pb-3 pl-9" />
            </li>
          ))}
        </ul>
      ) : null}
      {etape.documents?.length ? (
        <div className="flex flex-wrap gap-2 pb-3 pl-9">
          {etape.documents.map((d) => (
            <a key={d.href} href={d.href} className={buttonVariants({ variant: "outline", size: "sm" })}>
              {d.cle === "contrat_a_signer" ? (
                <Signature data-icon="inline-start" aria-hidden="true" />
              ) : (
                <Download data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
              )}
              {LIBELLES_DOCUMENT[d.cle]}
            </a>
          ))}
        </div>
      ) : null}
    </li>
  );
}

// Bouton de la prochaine étape, ou ce qui reste à attendre. `principale` : l'action principale de l'écran, en jaune
export function ProchaineEtape({ parcours, principale = false, className }: { parcours: ParcoursInscription; principale?: boolean; className?: string }) {
  const { prochaine } = parcours;
  if (prochaine?.href)
    return (
      <Link href={prochaine.href} className={cn(buttonVariants({ variant: principale ? "jaune" : "default" }), className)}>
        {actionEtape(prochaine)}
        <ArrowRight data-icon="inline-end" strokeWidth={1.75} aria-hidden="true" />
      </Link>
    );
  const attente = parcours.etapes.find((e) => e.etat === "fermee" && e.cle !== "documents");
  return (
    <p className={cn("texte-meta text-ink-3", className)}>
      {parcours.statut === "TERMINEE" || parcours.statut === "ABANDON" || !attente
        ? "Rien à faire pour l’instant"
        : `Prochaine étape${FINE}: ${TITRES_ETAPE[attente.cle].toLowerCase()}, ${detailEtape(attente, parcours.statut).toLowerCase()}`}
    </p>
  );
}

export function CarteParcours({ parcours, principale = false }: { parcours: ParcoursInscription; principale?: boolean }) {
  const statut = STATUTS[parcours.statut];
  const idTitre = `parcours-${parcours.id}`;
  const { enCours } = parcours;
  return (
    <section aria-labelledby={idTitre} className={cn(cardVariants(), "gap-0 px-5 pt-5 pb-4 sm:px-6")}>
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="grid min-w-0 gap-1">
          <h2 id={idTitre} className="titre-section text-balance">
            {typographie(parcours.formation.titre)}
          </h2>
          <p className="texte-meta text-pretty text-ink-3">
            {typographie(parcours.session.nom)} · {metaSession(parcours.session)}
          </p>
        </div>
        <Etat ton={statut.ton}>{statut.texte}</Etat>
      </header>
      <div className="flex flex-wrap items-center gap-3 pt-4 pb-4">
        <ProchaineEtape parcours={parcours} principale={principale} />
        {/* Pendant le cours, rejoindre sa salle passe avant tout : l'action est aussi en tête de carte */}
        {enCours ? <RejoindreCreneau creneau={enCours} principale /> : null}
      </div>
      <ol className="grid border-t border-line" aria-label="Étapes du parcours">
        {parcours.etapes.map((e) => (
          <EtapeParcours key={e.cle} etape={e} statut={parcours.statut} />
        ))}
      </ol>
    </section>
  );
}
