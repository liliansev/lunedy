import { BookOpenText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { BandeLive } from "@/components/eleve/bande-live";
import { AncreEspace } from "@/components/eleve/espace-offre/ancre";
import { AteliersEspace } from "@/components/eleve/espace-offre/ateliers-espace";
import { CarteSujet } from "@/components/eleve/espace-offre/carte-sujet";
import { LivesEspace } from "@/components/eleve/espace-offre/lives-espace";
import { EntetePageEleve } from "@/components/eleve/entete-page-eleve";
import { LigneFormation } from "@/components/eleve/liste-accueil";
import { buttonVariants } from "@/components/ui/button";
import { cardVariants } from "@/components/ui/card";
import { espaceDuTag } from "@/lib/espace-offre";
import { fonctionActive } from "@/lib/fonctions";
import { exigerUtilisateur } from "@/lib/session";
import { cn } from "@/lib/utils";
import { cleTagSchema } from "@/lib/validations/espace-offre";

async function lire(params: PageProps<"/espaces/[cle]">["params"]) {
  const { cle } = await params;
  const v = cleTagSchema.safeParse(cle);
  if (!v.success) return null;
  const utilisateur = await exigerUtilisateur();
  // Lives, présence, sujet et accès dépendent de l'heure de la requête.
  await connection();
  return espaceDuTag(utilisateur, v.data);
}

export async function generateMetadata({ params }: PageProps<"/espaces/[cle]">): Promise<Metadata> {
  const espace = await lire(params);
  // Sans accès (ou clé inconnue) : la page affichée est introuvable, l'onglet le dit aussi.
  return { title: espace?.tag.nom ?? "Page introuvable" };
}

// Espace d'un tag (bootcamp, formation, lives), pour l'élève qui y a un accès actif : l'en-tête, le live en cours ou le
// prochain sur la scène (un moment d'apprentissage : « Rejoindre », « Me rappeler »), puis la liste des lives
// (présence, thèmes proposés), les formations (une ligne chacune, comme « Mes formations » de l'accueil depuis le
// 2026-11-13 : pas de carte à couverture ni d'action par formation, la ligne mène à sa page) et les livrables ; le
// sujet de projet à droite dès 1 000 px de contenu, sous le prochain live avant. Sans accès actif : page introuvable.
// Les dates du programme et le prix sont sur l'offre, pas ici.
export default async function PageEspace({ params }: PageProps<"/espaces/[cle]">) {
  const espace = await lire(params);
  if (!espace) notFound();
  const { tag, prochain, lives, formations, ateliers, sujet } = espace;
  // Un groupe qui ne donne que l'accès aux lives (« Lives ») n'a rien à lui : sa page répéterait « Lives » sous « Lives »
  // et dirait « Aucun live prévu » alors que la page des lives en montre. Elle y mène donc.
  // Lives coupés dans les réglages (Fonctions) : rien à montrer non plus, la page n'existe pas.
  const livesAllumes = await fonctionActive("lives");
  if (espace.ouvreLesLives && !lives.aVenir.length && !lives.passes.length && !formations.length && !ateliers.length && !sujet) {
    if (!livesAllumes) notFound();
    redirect("/evenements");
  }
  const enDirect = lives.aVenir.filter((e) => e.etat === "direct").length;
  const aVenir = lives.aVenir.length - enDirect;
  const aRendre = ateliers.filter((a) => a.etat === "a_faire").length;
  // « 2 formations · 1 live en cours · 2 lives à venir · 1 livrable à rendre » (seuls les livrables qui restent à rendre
  // comptent) ; sans live à venir, les lives passés. Les nombres en mono, le reste en texte méta.
  const n = (valeur: number) => <span className="donnee">{valeur}</span>;
  const morceaux = [
    formations.length ? (
      <>
        {n(formations.length)} {formations.length > 1 ? "formations" : "formation"}
      </>
    ) : null,
    enDirect ? (
      <>
        {n(enDirect)} {enDirect > 1 ? "lives en cours" : "live en cours"}
      </>
    ) : null,
    aVenir ? (
      <>
        {n(aVenir)} {aVenir > 1 ? "lives à venir" : "live à venir"}
      </>
    ) : null,
    !enDirect && !aVenir && lives.passes.length ? (
      <>
        {n(lives.passes.length)} {lives.passes.length > 1 ? "lives passés" : "live passé"}
      </>
    ) : null,
    aRendre ? (
      <>
        {n(aRendre)} {aRendre > 1 ? "livrables à rendre" : "livrable à rendre"}
      </>
    ) : null,
  ].filter((m) => m !== null);
  const meta = morceaux.length
    ? morceaux.map((m, i) => (
        <span key={i} className="whitespace-nowrap">
          {i ? " · " : null}
          {m}
        </span>
      ))
    : null;
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-carte px-page py-page">
      <AncreEspace />
      <EntetePageEleve
        titre={tag.nom}
        meta={meta}
        action={
          espace.presentation ? (
            <Link href={espace.presentation} className={buttonVariants({ variant: "outline" })}>
              <BookOpenText data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
              Présentation et programme
            </Link>
          ) : null
        }
      />

      {prochain ? <BandeLive evenement={prochain} suite={{ href: "#lives", libelle: "Tous les lives" }} /> : null}

      <div className={cn("grid items-start gap-carte", sujet && "@min-[1000px]:grid-cols-[minmax(0,1fr)_380px]")}>
        {sujet ? <CarteSujet cle={tag.cle} sujet={sujet} className="@min-[1000px]:col-start-2 @min-[1000px]:row-start-1" /> : null}
        <div className="grid min-w-0 gap-carte @min-[1000px]:col-start-1 @min-[1000px]:row-start-1">
          {livesAllumes ? <LivesEspace lives={lives} enTete={prochain?.id} presence={espace.presence} tousLesLives={espace.ouvreLesLives} /> : null}
          {formations.length ? (
            <section aria-labelledby="titre-formations" className="grid gap-3.5">
              <div className="flex items-baseline gap-2.5">
                <h2 id="titre-formations" className="titre-section">
                  {formations.length > 1 ? "Formations" : "Formation"}
                </h2>
                {formations.length > 1 ? <span className="donnee text-ink-3">{formations.length}</span> : null}
              </div>
              <ul className={cn(cardVariants(), "grid divide-y divide-line overflow-hidden")}>
                {formations.map(({ formation, prochaine }) => (
                  <LigneFormation key={formation.id} formation={formation} prochaine={prochaine} />
                ))}
              </ul>
            </section>
          ) : null}
          <AteliersEspace ateliers={ateliers} />
        </div>
      </div>
    </main>
  );
}
