import { ArrowRight, Check, ChevronDown, Download, LockKeyhole, Video } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { dateCourte, heure } from "@/components/eleve/format";
import { Etat } from "@/components/etat";
import { actionEtape, detailEtape, detailPassage, horaireCourt, metaSession, STATUTS, TITRES_ETAPE } from "@/components/qualiopi/textes-parcours";
import { Scene } from "@/components/scene";
import { buttonVariants } from "@/components/ui/button";
import { cardVariants } from "@/components/ui/card";
import { Progress, ProgressIndicator, ProgressTrack } from "@/components/ui/progress";
import { type CreneauParcours, entreeDepassee, type Etape, type ParcoursInscription } from "@/lib/qualiopi/parcours";
import { styleMatiere } from "@/lib/matiere";
import { INSECABLE, typographie } from "@/lib/typographie";
import { momentDuJour, partiesParis } from "@/lib/heure-paris";
import { cn } from "@/lib/utils";

const LIBELLES_DOCUMENT: Record<NonNullable<Etape["documents"]>[number]["cle"], string> = {
  certificat: "Certificat de réalisation",
  attestation: "Attestation de fin de formation",
  convocation: "Convocation",
  contrat: "Contrat de formation",
  contrat_a_signer: "Contrat à signer",
  grille: "Grille d’évaluation",
};

// Une formation du stagiaire, de haut en bas : l'action du moment, sur la scène ; où il en est ; ses rendez-vous ; ce qui
// reste à faire ; ses documents. Une seule liste à la fois, jamais emboîtée. Ce qui est fait est replié à la fin.
export function CarteParcours({ parcours, principale = false }: { parcours: ParcoursInscription; principale?: boolean }) {
  const idTitre = `parcours-${parcours.id}`;
  const statut = STATUTS[parcours.statut];
  const { enCours, prochaine } = parcours;
  const actif = parcours.statut !== "ABANDON";
  // Une salle ouverte se rejoint depuis toute carte ; une simple étape ne prend la couverture que sur la première
  const vedette = enCours || (actif && principale && prochaine?.href) ? <VedetteParcours parcours={parcours} /> : null;

  const etapes = parcours.etapes.filter((e) => e.cle !== "documents" && !entreeDepassee(e, parcours.statut));
  const creneaux = parcours.etapes.flatMap((e) => e.creneaux ?? []);
  const passages = parcours.etapes.flatMap((e) => e.passages ?? []);
  // Chaque créneau et chaque épreuve compte à sa place, avec les rendez-vous : les étapes « Émargement » et « Épreuve » ne
  // redisent pas la même chose
  const simples = etapes.filter((e) => e.cle !== "emargement" && e.cle !== "jury");

  // Les créneaux à signer aujourd'hui passent devant tout le reste, sauf celui que la couverture porte déjà
  const enVedette = enCours ?? (vedette && prochaine?.cle === "emargement" ? creneaux.find((c) => c.etat === "a_signer") : null);
  const aSigner = creneaux.filter((c) => c.etat === "a_signer" && c.id !== enVedette?.id);
  const rendezVous = [
    ...creneaux
      .filter((c) => c.etat === "a_venir" && c.id !== enVedette?.id)
      .map((c) => ({ id: c.id, date: c.debut as Date | null, noeud: <LigneCreneau key={c.id} creneau={c} /> })),
    ...passages
      .filter((p) => p.etat !== "signe" && p.etat !== "absent")
      .map((p) => ({
        id: p.id,
        date: p.debut,
        noeud: <Ligne key={p.id} repere={<Jour date={p.debut} />} titre={typographie(p.titre)} detail={detailPassage(p)} href={p.href} />,
      })),
  ].sort((a, b) => (a.date?.getTime() ?? Infinity) - (b.date?.getTime() ?? Infinity));

  const aFaire = simples.filter((e) => e.etat === "a_faire" && (enCours || e.cle !== prochaine?.cle));
  const plusTard = simples.filter((e) => e.etat === "fermee");
  const pieces = parcours.etapes.flatMap((e) => e.documents ?? []);
  const contrat = pieces.find((d) => d.cle === "contrat_a_signer");
  const documents = pieces.filter((d) => d !== contrat);
  const faites = simples.filter((e) => e.etat === "faite");
  const passes = creneaux.filter((c) => c.etat === "signe" || c.etat === "manque");
  const epreuves = passages.filter((p) => p.etat === "signe" || p.etat === "absent");

  // Un seul compte : chaque ligne de la carte (étape, créneau, épreuve) vaut une étape, et « Déjà fait » dit le même nombre
  const avancees = faites.length + passes.length + epreuves.length;
  const total = simples.length + creneaux.length + passages.length;

  return (
    <section aria-labelledby={idTitre} className={cn(cardVariants(), "gap-0 overflow-hidden p-0")}>
      {vedette ? (
        <Scene coins="aucun" reliure className="grid gap-4 p-4 sm:p-6">
          {vedette}
        </Scene>
      ) : null}

      <header className="grid gap-3 p-4 sm:px-6 sm:py-5">
        <div className="grid gap-1">
          <h2 id={idTitre} className="titre-carte text-pretty">
            {typographie(parcours.formation.titre)}
          </h2>
          <p className="texte-meta flex flex-wrap items-center gap-x-3 gap-y-0.5 text-ink-3">
            <span>
              {typographie(parcours.session.nom)}, {metaSession(parcours.session)}
            </span>
            {parcours.statut === "EN_COURS" || parcours.statut === "INSCRIT" ? null : <Etat ton={statut.ton}>{statut.texte}</Etat>}
          </p>
        </div>
        {actif && total ? (
          <div className="grid gap-1.5">
            <p className="text-sm text-ink-2">
              <span className="font-semibold text-ink tabular-nums">{avancees}</span> {avancees > 1 ? "étapes" : "étape"} sur{INSECABLE}
              <span className="tabular-nums">{total}</span>
            </p>
            <Progress value={Math.round((avancees / total) * 100)} aria-label={`${avancees} étapes faites sur ${total}`}>
              <ProgressTrack>
                <ProgressIndicator />
              </ProgressTrack>
            </Progress>
          </div>
        ) : null}
        {!vedette && actif && prochaine?.href ? (
          <Link href={prochaine.href} className={cn(buttonVariants({ variant: "outline" }), "justify-self-start")}>
            {actionEtape(prochaine)}
            <ArrowRight data-icon="inline-end" strokeWidth={1.75} aria-hidden="true" />
          </Link>
        ) : null}
      </header>

      {aSigner.length ? (
        <Bloc titre="À signer aujourd’hui">
          {aSigner.map((c) => (
            <LigneCreneau key={c.id} creneau={c} />
          ))}
        </Bloc>
      ) : null}

      {rendezVous.length ? <Bloc titre="Prochains rendez-vous">{rendezVous.map((r) => r.noeud)}</Bloc> : null}

      {contrat || aFaire.length || plusTard.length ? (
        <Bloc titre="Ce qui reste">
          {contrat ? (
            <Ligne
              repere={<Pastille etat="a_faire" />}
              titre="Contrat de formation"
              detail={<DetailDu retard={parcours.commencee}>À signer</DetailDu>}
              href={contrat.href}
            />
          ) : null}
          {aFaire.map((e) => (
            <Ligne
              key={e.cle}
              repere={<Pastille etat="a_faire" />}
              titre={TITRES_ETAPE[e.cle]}
              detail={<DetailDu retard={enRetard(parcours, e)}>{detailEtape(e, parcours.statut)}</DetailDu>}
              href={e.href}
            />
          ))}
          {plusTard.map((e) => (
            <Ligne
              key={e.cle}
              repere={<Pastille etat="fermee" />}
              titre={TITRES_ETAPE[e.cle]}
              detail={e.ouvreLe ? `Dès le ${dateCourte(e.ouvreLe)}` : "En fin de formation"}
              attenuee
            />
          ))}
        </Bloc>
      ) : null}

      {documents.length ? (
        <Bloc titre="Vos documents" liste={false}>
          <div className="flex flex-wrap gap-2 pt-1 pb-1.5">
            {documents.map((d) => (
              <a key={d.href} href={d.href} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "relative cible-tactile")}>
                <Download data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
                {LIBELLES_DOCUMENT[d.cle]}
              </a>
            ))}
          </div>
        </Bloc>
      ) : null}

      {avancees ? (
        <details className="group/fait border-t border-line">
          <summary className="anneau-dedans flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 text-sm font-semibold text-ink hover:bg-hover sm:px-6 [&::-webkit-details-marker]:hidden">
            <span className="flex-1">
              Déjà fait <span className="font-normal text-ink-3 tabular-nums">{avancees}</span>
            </span>
            <ChevronDown className="size-4 text-ink-3 transition-transform duration-150 group-open/fait:rotate-180" strokeWidth={1.75} aria-hidden="true" />
          </summary>
          <ul className="px-4 pb-3 sm:px-6">
            {faites.map((e) => (
              <Ligne key={e.cle} repere={<Pastille etat="faite" />} titre={TITRES_ETAPE[e.cle]} detail={detailEtape(e, parcours.statut)} href={e.href} />
            ))}
            {passes.map((c) => (
              <Ligne
                key={c.id}
                repere={<Pastille etat={c.etat === "signe" ? "faite" : "manque"} />}
                titre={c.intitule ? typographie(c.intitule) : momentDuJour(partiesParis(c.debut).heure, partiesParis(c.fin).heure)}
                detail={`${dateCourte(c.debut)}, ${c.etat === "signe" ? "signé" : "non signé"}`}
                href={c.href}
              />
            ))}
            {epreuves.map((p) => (
              <Ligne
                key={p.id}
                repere={<Pastille etat={p.etat === "signe" ? "faite" : "manque"} />}
                titre={typographie(p.titre)}
                detail={detailPassage(p)}
                href={p.href}
              />
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}

// Ce qui se fait avant de commencer est en retard une fois la session ouverte
const enRetard = (parcours: ParcoursInscription, e: Etape) =>
  parcours.commencee && (e.cle === "accueil" || e.cle === "besoins" || e.cle === "evaluation_entree");

function DetailDu({ retard, children }: { retard: boolean; children: ReactNode }) {
  return retard ? <Etat ton="attention">En retard</Etat> : children;
}

// L'action du moment, à poser sur une couverture : la salle ouverte, sinon la prochaine étape
export function VedetteParcours({ parcours }: { parcours: ParcoursInscription }) {
  const { enCours, prochaine } = parcours;
  if (enCours) return <CreneauEnCours creneau={enCours} />;
  if (!prochaine?.href) return null;
  const aSigner = prochaine.cle === "emargement" ? prochaine.creneaux?.find((c) => c.etat === "a_signer") : null;
  return aSigner ? <CreneauASigner creneau={aSigner} /> : <EtapeEnCours etape={prochaine} />;
}

// Démarches dues en plus de celle de la couverture (accueil de l'élève) : une ligne par créneau à signer, comme les compte
// demarchesDues
export function autresDemarches(parcours: ParcoursInscription) {
  const { enCours, prochaine } = parcours;
  const contrat = parcours.etapes.flatMap((e) => e.documents ?? []).find((d) => d.cle === "contrat_a_signer");
  const premier = enCours ? null : prochaine?.cle;
  const aSigner = parcours.etapes.flatMap((e) => e.creneaux ?? []).filter((c) => c.etat === "a_signer");
  const porte = enCours?.id ?? (premier === "emargement" ? aSigner[0]?.id : null);
  const etapes = parcours.etapes.filter(
    (e) => e.etat === "a_faire" && e.href && e.cle !== "formation" && e.cle !== "emargement" && e.cle !== premier && !entreeDepassee(e, parcours.statut),
  );
  return [
    ...aSigner
      .filter((c) => c.id !== porte)
      .map((c) => ({ cle: c.id, titre: `Présence du ${dateCourte(c.debut)}, ${heure(c.debut)}`, href: c.href, retard: false })),
    ...(contrat ? [{ cle: "contrat", titre: "Contrat de formation", href: contrat.href, retard: parcours.commencee }] : []),
    ...etapes.map((e) => ({ cle: e.cle as string, titre: TITRES_ETAPE[e.cle], href: e.href!, retard: enRetard(parcours, e) })),
  ];
}

// L'action du moment : un créneau dont la salle est ouverte. Rejoindre d'abord, signer ensuite.
function CreneauEnCours({ creneau }: { creneau: CreneauParcours }) {
  const salles = creneau.salles.filter((s) => s.rejoindre);
  const seule = salles.length === 1 ? salles[0]! : null;
  const aSigner = creneau.etat === "a_signer";
  return (
    <>
      <div className="grid gap-1">
        <p className="text-sm font-medium text-on-canvas-2">En ce moment</p>
        <p className="titre-section text-2xl text-balance text-on-canvas">{creneau.intitule ? typographie(creneau.intitule) : "Votre créneau du jour"}</p>
        <p className="text-sm text-on-canvas-2">
          {heure(creneau.debut)} à {heure(creneau.fin)}
          {seule ? `, ${typographie(seule.libelle)}${seule.formateur ? ` avec ${seule.formateur}` : ""}` : null}
        </p>
      </div>
      <div className="grid gap-2 sm:flex sm:flex-wrap">
        {salles.map((s) => (
          <a key={s.id} href={s.rejoindre!} target="_blank" rel="noopener noreferrer" className={cn(buttonVariants({ variant: "jaune" }), "min-w-0")}>
            <Video data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
            <span className="min-w-0 truncate">{seule ? "Rejoindre la réunion" : `Rejoindre ${typographie(s.libelle)}`}</span>
            <span className="sr-only">{seule ? `, ${typographie(seule.libelle)}` : null} (nouvel onglet)</span>
          </a>
        ))}
        {aSigner ? (
          <Link href={creneau.href} className={buttonVariants({ variant: "scene" })}>
            Signer ma présence
          </Link>
        ) : null}
      </div>
    </>
  );
}

function CreneauASigner({ creneau }: { creneau: CreneauParcours }) {
  return (
    <>
      <div className="grid gap-1">
        <p className="text-sm font-medium text-on-canvas-2">À signer aujourd’hui</p>
        <p className="titre-section text-2xl text-balance text-on-canvas">{creneau.intitule ? typographie(creneau.intitule) : "Votre créneau du jour"}</p>
        <p className="text-sm text-on-canvas-2">
          {heure(creneau.debut)} à {heure(creneau.fin)}
        </p>
      </div>
      <Link href={creneau.href} className={cn(buttonVariants({ variant: "jaune" }), "sm:justify-self-start")}>
        Signer ma présence
        <ArrowRight data-icon="inline-end" strokeWidth={1.75} aria-hidden="true" />
      </Link>
    </>
  );
}

function EtapeEnCours({ etape }: { etape: Etape }) {
  return (
    <>
      <div className="grid gap-1">
        <p className="text-sm font-medium text-on-canvas-2">À faire maintenant</p>
        <p className="titre-section text-2xl text-balance text-on-canvas">{TITRES_ETAPE[etape.cle]}</p>
      </div>
      <Link href={etape.href!} className={cn(buttonVariants({ variant: "jaune" }), "sm:justify-self-start")}>
        {actionEtape(etape)}
        <ArrowRight data-icon="inline-end" strokeWidth={1.75} aria-hidden="true" />
      </Link>
    </>
  );
}

function Bloc({ titre, liste = true, children }: { titre: string; liste?: boolean; children: ReactNode }) {
  return (
    <div className="grid gap-1 border-t border-line px-4 py-3 sm:px-6 sm:py-4">
      <h3 className="text-sm font-semibold text-ink">{titre}</h3>
      {liste ? <ul>{children}</ul> : children}
    </div>
  );
}

// Une ligne : son repère, son nom, et ce qu'il faut savoir : à droite, ou dessous au téléphone.
function Ligne({
  repere,
  titre,
  detail,
  href,
  attenuee = false,
}: {
  repere: ReactNode;
  titre: string;
  detail: ReactNode;
  href?: string | null;
  attenuee?: boolean;
}) {
  const contenu = (
    <>
      {repere}
      <span className="grid min-w-0 flex-1 gap-x-4 sm:flex sm:items-baseline sm:justify-between">
        <span className={cn("text-sm", attenuee ? "text-ink-2" : "font-medium text-ink")}>{titre}</span>
        <span className="texte-meta text-ink-3">{detail}</span>
      </span>
      {href ? <ArrowRight data-fleche className="size-4 flex-none text-ink-3" strokeWidth={1.75} aria-hidden="true" /> : null}
    </>
  );
  const classes = "flex min-h-11 items-center gap-3 py-1.5";
  return (
    <li>
      {href ? (
        <Link href={href} className={cn(classes, "anneau-dedans -mx-2 rounded-lg px-2 transition-colors duration-150 hover:bg-hover")}>
          {contenu}
        </Link>
      ) : (
        <div className={classes}>{contenu}</div>
      )}
    </li>
  );
}

function LigneCreneau({ creneau: c }: { creneau: CreneauParcours }) {
  const salle = c.sansSalle
    ? "salle à venir"
    : c.salles.length === 1
      ? typographie(c.salles[0]!.libelle)
      : c.salles.length
        ? `${c.salles.length}${INSECABLE}salles`
        : null;
  return (
    <Ligne
      repere={<Jour date={c.debut} />}
      titre={c.intitule ? typographie(c.intitule) : "Classe"}
      detail={
        c.etat === "a_signer" ? (
          <Etat ton="attention">
            À signer, {heure(c.debut)} à {heure(c.fin)}
          </Etat>
        ) : (
          [horaireCourt(c), salle].filter(Boolean).join(", ")
        )
      }
      href={c.etat === "a_signer" ? c.href : null}
    />
  );
}

// Jour d'un rendez-vous, en petite tuile ; la date se lit en entier dans le détail
function Jour({ date }: { date: Date | null }) {
  const [numero, mois] = date ? dateCourte(date).split(/\s/) : ["…", ""];
  return (
    <span
      aria-hidden="true"
      style={styleMatiere("bleu")}
      className="grid w-10 flex-none justify-items-center gap-0.5 rounded-md bg-(--matiere) py-1.5 leading-none text-encre-matiere"
    >
      <span className="text-xs leading-none font-medium">{mois?.replace(".", "")}</span>
      <span className="text-base leading-none font-semibold tabular-nums">{numero}</span>
    </span>
  );
}

function Pastille({ etat }: { etat: "faite" | "a_faire" | "fermee" | "manque" }) {
  if (etat === "faite")
    return (
      <span className="grid size-5 flex-none place-items-center rounded-full bg-success/15 text-success-text" aria-hidden="true">
        <Check className="size-3" strokeWidth={3} />
      </span>
    );
  if (etat === "fermee") return <LockKeyhole className="mx-0.5 size-4 flex-none text-ink-3" strokeWidth={1.75} aria-hidden="true" />;
  return (
    <span
      className={cn("size-5 flex-none rounded-full border-[1.5px]", etat === "manque" ? "border-dashed border-ink-3" : "border-control-line")}
      aria-hidden="true"
    />
  );
}
