import { ArrowDown, ArrowRight, CalendarCheck, CalendarClock, CalendarDays, Eye, LayoutDashboard, type LucideIcon, Mail, Users } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ChoixFormule } from "@/components/eleve/boutique/choix-formule";
import { enMots, finApresAchat, formuleAffichee, places, prixDAppel } from "@/components/eleve/boutique/format-offre";
import { PanneauEntete } from "@/components/eleve/entete-formation";
import { dateCourte, dateLongue, heure, pluriel } from "@/components/eleve/format";
import { LienContact, SiContact } from "@/components/contact";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { cardVariants } from "@/components/ui/card";
import type { OffreBoutique } from "@/lib/boutique";
import { FINE, INSECABLE } from "@/lib/typographie";
import { cn } from "@/lib/utils";

// Où en est l'élève devant une offre : inscrit, rien de neuf pour lui (il a déjà tous ses tags), inscriptions terminées, complet,
// aucune formule en vente, ou ouverte (il peut choisir une formule). Une offre renouvelable (tous ses accès ont une
// durée) reste ouverte à l'élève inscrit tant qu'elle se vend : il la rachète pour prolonger.
export type EtatVitrine = "inscrit" | "deja" | "terminees" | "complet" | "hors_vente" | "ouverte";

export function etatVitrine(offre: OffreBoutique): EtatVitrine {
  const enVente = !offre.ventes.raison && offre.formules.length > 0;
  if (offre.inscrit && !(offre.renouvelable && enVente && !offre.dejaTout)) return "inscrit";
  if (offre.dejaTout) return "deja";
  if (offre.ventes.raison) return offre.ventes.raison;
  return offre.formules.length ? "ouverte" : "hors_vente";
}

// Liens vers ce que l'offre ouvre : la formation (une seule) ou « Mes formations » (plusieurs), puis l'espace de chaque
// tag qui a des lives ou des réglages de bootcamp (/espaces/<clé>) ; sans espace, « Voir les lives » s'il y en a, ou
// si l'offre donne l'accès aux lives.
function LiensOuverts({ offre, variante }: { offre: OffreBoutique; variante: "jaune" | "scene" }) {
  const [premiere] = offre.formations;
  const { espaces } = offre;
  return (
    <>
      {premiere ? (
        <Link href={offre.formations.length > 1 ? "/" : `/formations/${premiere.slug}`} className={buttonVariants({ variant: variante })}>
          {offre.formations.length > 1 ? "Mes formations" : "Ouvrir la formation"}
          <ArrowRight data-icon="inline-end" strokeWidth={1.75} aria-hidden="true" />
        </Link>
      ) : null}
      {espaces.map((espace, i) => (
        <Link key={espace.cle} href={`/espaces/${espace.cle}`} className={buttonVariants({ variant: premiere || i ? "scene" : variante })}>
          <LayoutDashboard data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
          {espaces.length > 1 ? `Espace ${espace.nom}` : "Mon espace"}
        </Link>
      ))}
      {!espaces.length && (offre.lives.length || offre.accesLives) ? (
        <Link href="/evenements" className={buttonVariants({ variant: premiere ? "scene" : variante })}>
          <CalendarDays data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
          Voir les lives
        </Link>
      ) : null}
    </>
  );
}

// Suite proposée quand l'offre ne prend plus d'inscription (2026-11-13 : une page de vente ne finit pas en impasse) :
// les autres offres en vente (page « Catalogue »), sinon un e-mail à l'équipe pour être prévenu (le libellé
// dit que c'est un e-mail à écrire, pas une inscription à une liste ; court, il tient dans le panneau au téléphone).
function SuiteFermee({ autres }: { autres: number }) {
  return autres ? (
    <Link href="/catalogue" className={buttonVariants({ variant: "jaune" })}>
      {autres > 1 ? "Voir les autres offres" : "Voir l’autre offre"}
      <ArrowRight data-icon="inline-end" strokeWidth={1.75} aria-hidden="true" />
    </Link>
  ) : (
    <LienContact className={buttonVariants({ variant: "jaune" })}>
      <Mail data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
      Écrire pour être prévenu
    </LienContact>
  );
}

// Panneau de l'en-tête de la vitrine, sur la scène (même verre que « À suivre ») : le prix d'appel et « Choisir ma
// formule » (vers la carte des formules, plus bas) quand l'offre est ouverte, retirés dès 1 000 px de contenu par
// l'en-tête (la carte des formules est alors à droite, collante) ; sinon ce qui en tient lieu, avec une suite quand elle
// est fermée (`autres` : nombre d'autres offres en vente). Places, date limite, essai et codes promo ne se disent que
// dans la carte des formules (une seule mention). Pas de titre : le prix n'est pas une section (un libellé dit ce qu'il
// est).
export function PanneauVitrine({ offre, autres = 0 }: { offre: OffreBoutique; autres?: number }) {
  const etat = etatVitrine(offre);
  if (etat === "inscrit") {
    return (
      <PanneauEntete titre="Inscription confirmée" action={<LiensOuverts offre={offre} variante="jaune" />}>
        Votre accès est ouvert
      </PanneauEntete>
    );
  }
  if (etat === "deja") {
    return (
      <PanneauEntete titre="Déjà dans vos accès" action={<LiensOuverts offre={offre} variante="jaune" />}>
        Vous avez déjà tout ce qu’elle donne
      </PanneauEntete>
    );
  }
  if (etat === "terminees") {
    return (
      <PanneauEntete titre="Inscriptions terminées" action={<SuiteFermee autres={autres} />}>
        {offre.ventes.fin ? `Elles ont pris fin le ${dateCourte(offre.ventes.fin)}` : "Cette offre ne prend plus d’inscription"}
      </PanneauEntete>
    );
  }
  if (etat === "complet") {
    return (
      <PanneauEntete titre="Complet" action={<SuiteFermee autres={autres} />}>
        {offre.ventes.placesMax === 1
          ? "La place est prise"
          : offre.ventes.placesMax
            ? `Les ${pluriel(offre.ventes.placesMax, "place")} sont prises`
            : "Toutes les places sont prises"}
      </PanneauEntete>
    );
  }
  if (etat === "hors_vente") {
    return (
      <PanneauEntete titre="Pas encore en vente" action={<SuiteFermee autres={autres} />}>
        Les inscriptions ne sont pas ouvertes
      </PanneauEntete>
    );
  }

  const prix = prixDAppel(offre.formules);
  return (
    <div
      id="tarif"
      className="grid content-start justify-items-start gap-2.5 rounded-panneau border border-canvas-line bg-on-canvas/6 dark:bg-on-canvas/11 p-[18px]"
    >
      <p className="surtitre text-on-canvas-2">{offre.formules.length > 1 ? `${offre.formules.length}${INSECABLE}formules` : "Tarif"}</p>
      {prix ? (
        <p className="titre-section text-balance text-on-canvas tabular-nums">
          <span aria-hidden="true">{prix}</span>
          <span className="sr-only">{enMots(prix)}</span>
        </p>
      ) : null}
      {offre.finAcces ? <p className="texte-meta text-on-canvas-2">Votre accès court jusqu’au {dateCourte(offre.finAcces)}</p> : null}
      <a href="#formules" className={cn(buttonVariants({ variant: "jaune", size: "lg" }), "mt-1.5")}>
        {offre.finAcces ? "Prolonger mon accès" : "Choisir ma formule"}
        <ArrowDown data-icon="inline-end" strokeWidth={1.75} aria-hidden="true" />
      </a>
    </div>
  );
}

// Une ligne d'information de la carte d'inscription : icône de 16 px, texte méta.
function Info({ Icone, children }: { Icone: LucideIcon; children: ReactNode }) {
  return (
    <li className="texte-meta flex items-start gap-2.5 text-ink-2">
      <Icone className="mt-px size-4 flex-none text-ink-3" strokeWidth={1.75} aria-hidden="true" />
      <span className="min-w-0 flex-1 text-pretty">{children}</span>
    </li>
  );
}

// Ce qui remplace « Continuer vers le paiement » quand rien ne peut partir : l'admin regarde l'espace en aperçu (le
// paiement inscrirait son compte d'aperçu), ou chaque formule commence par un essai déjà pris. Null : le bouton.
function paiementBloque({ apercu, disponibles, total }: { apercu: boolean; disponibles: number; total: number }) {
  if (apercu) {
    return (
      <Alert variant="info">
        <Eye strokeWidth={1.75} aria-hidden="true" />
        <AlertDescription>Vous regardez l’espace en aperçu{FINE}: quittez l’aperçu pour acheter.</AlertDescription>
      </Alert>
    );
  }
  if (disponibles) return null;
  return (
    <p className="texte-meta text-pretty text-ink-2">
      {total > 1 ? "Chaque formule commence" : "Cette formule commence"} par un essai, que vous avez déjà pris sur cette offre. Pour vous réinscrire, écrivez à{" "}
      <LienContact className="lien" />.
    </p>
  );
}

// Jauge des places : un segment par place, les places libres en encre, les prises en filet appuyé. Seulement jusqu'à
// 40 places (au-delà, un segment ne se voit plus) ; décorative, le texte au-dessus dit le compte.
function JaugePlaces({ restantes, max }: { restantes: number; max: number }) {
  if (max > 40) return null;
  const prises = max - restantes;
  return (
    <span aria-hidden="true" className="mt-2 flex h-1 w-full gap-[3px]">
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={cn("min-w-0 flex-1 rounded-full", i < prises ? "bg-line-strong" : "bg-marque-trait")} />
      ))}
    </span>
  );
}

// Carte des formules de la vitrine (à droite et collante dès 1 000 px de contenu, après le parcours en dessous ; refonte
// du 2026-12-06). Une seule formule : son prix en grand et ce qu'elle implique, sans rien à choisir (le titre de la
// carte, « Tarif », n'est lu que par les lecteurs d'écran). Plusieurs : « Choisir ma formule » et une ligne par formule.
// Puis ce qui presse (fin des inscriptions à l'heure de Paris, places qui restent, avec leur jauge), le bouton de
// paiement et, au pied, d'écrire avant de s'inscrire. Seulement quand l'offre est ouverte : sinon, le panneau de l'en-tête
// dit pourquoi. `apercu` : l'admin regarde l'espace comme un membre (lib/session.ts), les formules se lisent sans bouton
// de paiement. L'élève qui a déjà cette offre en cours (offre renouvelable, `finAcces`) lit jusqu'à quand son accès court
// et, quand toutes ses durées sont égales, jusqu'à quand il courra après l'achat (finApresAchat).
export function CarteInscription({ offre, apercu, className }: { offre: OffreBoutique; apercu: boolean; className?: string }) {
  const { ventes } = offre;
  const formules = offre.formules.map((f) => formuleAffichee(f, offre.essaiUtilise, offre));
  const seule = formules.length === 1 ? formules[0] : null;
  const titre = offre.finAcces ? "Prolonger mon accès" : seule ? "Tarif" : "Choisir ma formule";
  const apres = finApresAchat(offre);
  const bloque = paiementBloque({ apercu, disponibles: formules.filter((f) => !f.indisponible).length, total: formules.length });
  const infos = offre.finAcces || ventes.fin || (ventes.placesRestantes !== null && ventes.placesMax !== null);
  return (
    <section id="formules" aria-labelledby="titre-formules" className={cn(cardVariants(), "scroll-mt-page gap-5 px-5 pt-5 pb-5", className)}>
      <div className="grid gap-3">
        <h2 id="titre-formules" className={cn("titre-section", seule && !offre.finAcces && "sr-only")}>
          {titre}
        </h2>
        {seule ? (
          <div className="grid gap-1.5">
            <p className={cn("chiffre-cle", seule.indisponible ? "text-ink-3" : "text-ink")}>
              <span aria-hidden="true">{seule.prix}</span>
              <span className="sr-only">{seule.prixLu}</span>
            </p>
            <p className="texte-meta text-pretty text-ink-2">
              {seule.indisponible ?? (
                <>
                  <span className="font-medium text-ink">{seule.titre}.</span> {seule.detail}
                </>
              )}
            </p>
          </div>
        ) : null}
      </div>
      {infos ? (
        <ul className="grid gap-2.5 border-y border-line py-3.5">
          {offre.finAcces ? (
            <Info Icone={CalendarCheck}>
              Votre accès court jusqu’au <span className="font-semibold text-ink">{dateLongue(offre.finAcces)}</span>.{" "}
              {apres ? (
                <>
                  Avec cet achat, jusqu’au <span className="font-semibold text-ink">{dateLongue(apres)}</span>.
                </>
              ) : (
                "La durée achetée s’y ajoute."
              )}
            </Info>
          ) : null}
          {ventes.fin ? (
            <Info Icone={CalendarClock}>
              Inscriptions ouvertes jusqu’au{" "}
              <span className="font-semibold text-ink">
                {dateLongue(ventes.fin)} à <span className="donnee">{heure(ventes.fin)}</span>
              </span>{" "}
              (heure de Paris)
            </Info>
          ) : null}
          {ventes.placesRestantes !== null && ventes.placesMax !== null ? (
            <Info Icone={Users}>
              {ventes.placesRestantes >= ventes.placesMax ? (
                <>
                  <span className="font-semibold text-ink">{places(ventes.placesMax, ventes.placesMax)}</span> en tout, aucune encore prise
                </>
              ) : (
                <>
                  <span className="font-semibold text-ink">{places(ventes.placesRestantes, ventes.placesMax)}</span> sur{" "}
                  <span className="donnee">{ventes.placesMax}</span>
                </>
              )}
              <JaugePlaces restantes={ventes.placesRestantes} max={ventes.placesMax} />
            </Info>
          ) : null}
        </ul>
      ) : null}
      <ChoixFormule formules={formules} titreId="titre-formules" bloque={bloque} resume={!seule} />
      <SiContact>
        <p className="texte-meta flex items-start gap-2.5 border-t border-line pt-3.5 text-ink-3">
          <Mail className="mt-px size-4 flex-none" strokeWidth={1.75} aria-hidden="true" />
          <span className="text-pretty">
            Une question avant de vous inscrire{FINE}? Écrivez à <LienContact className="lien" />.
          </span>
        </p>
      </SiContact>
    </section>
  );
}
