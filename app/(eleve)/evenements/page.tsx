import { format, isValid, parse } from "date-fns";
import { fr } from "date-fns/locale";
import { CalendarClock, CalendarDays, Clock, History, Info, Lock, MessageSquarePlus, MonitorPlay, Play, Radio, TriangleAlert, Video, X } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { BoutonAbonnement } from "@/components/evenements/abonnement";
import { BadgeDirect } from "@/components/evenements/badge-direct";
import { bornesDuMois, Calendrier } from "@/components/evenements/calendrier";
import { bientot, heure, horaire, jourComplet } from "@/components/evenements/dates";
import { RafraichirAuxMoments } from "@/components/evenements/rafraichir";
import { TuileDate } from "@/components/evenements/tuile-date";
import { ControleSegmente } from "@/components/controle-segmente";
import { AgendaLive } from "@/components/eleve/agenda-live";
import { LienVitrine } from "@/components/eleve/boutique/lien-vitrine";
import { EntetePageEleve } from "@/components/eleve/entete-page-eleve";
import { RappelLive } from "@/components/eleve/rappel-live";
import { EtatVide } from "@/components/etat-vide";
import { Scene } from "@/components/scene";
import { Tag } from "@/components/tag";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { cardVariants } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formaterMinutes } from "@/lib/duree";
import { adresseAbonnement } from "@/lib/abonnement-agenda";
import { catalogueOuvert } from "@/lib/boutique";
import { vitrineCreem } from "@/lib/creem";
import {
  type EvenementAffiche,
  evenementsDuLecteur,
  evenementsDuMois,
  LIEN_APRES_MS,
  LIEN_AVANT_MS,
  lienRejoindre,
  prochainLive,
  type RetourRejoindre,
  retourRejoindreSchema,
} from "@/lib/evenements";
import { fonctionActive } from "@/lib/fonctions";
import { exigerUtilisateur } from "@/lib/session";
import { tagsDesLives } from "@/lib/catalogue";
import { FINE, guillemets, INSECABLE, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { idLiveSchema } from "@/lib/validations/espace-offre";
import { urlApp } from "@/lib/organisme/contexte";

export const metadata: Metadata = { title: "Lives" };

// Segments « À venir » et « Passés » de la vue Liste, vue Calendrier à part, et filtre par tag, dans l'adresse
// (« ?vue=passes&tag=make-essentiel », « ?vue=calendrier&mois=2026-11 ») : le retour arrière et le partage gardent
// l'affichage. L'ancienne adresse « ?vue=rediffusions » mène aux lives passés. Le tag est sa clé stable
// (lib/catalogue.ts, tagsDesLives), le nom affiché peut changer.
type Vue = "a-venir" | "passes" | "calendrier";
function adresseVue(vue: Vue, { mois, tag }: { mois?: Date; tag?: string | null } = {}) {
  const parametres = new URLSearchParams();
  if (vue !== "a-venir") parametres.set("vue", vue);
  if (vue === "calendrier" && mois) parametres.set("mois", format(mois, "yyyy-MM"));
  if (tag) parametres.set("tag", tag);
  const texte = parametres.toString();
  return texte ? `/evenements?${texte}` : "/evenements";
}
function lireVue(brut: Record<string, string | string[] | undefined>) {
  const valeur = (cle: string) => (Array.isArray(brut[cle]) ? brut[cle][0] : brut[cle]);
  const lue = valeur("vue");
  const vue: Vue = lue === "calendrier" ? "calendrier" : lue === "passes" || lue === "rediffusions" ? "passes" : "a-venir";
  const texteMois = valeur("mois");
  const lu = texteMois && /^20\d{2}-(0[1-9]|1[0-2])$/.test(texteMois) ? parse(texteMois, "yyyy-MM", new Date()) : null;
  const mois = lu && isValid(lu) ? lu : new Date();
  // Une clé de tag (60 caractères au plus, lib/validations/acces.ts) : comparée aux clés des tags affichés, une clé
  // inconnue est ignorée.
  const texteTag = valeur("tag")?.trim();
  const tag = texteTag && texteTag.length <= 60 ? texteTag : null;
  // Retour de /lives/<id>/rejoindre (app/lives/[id]/rejoindre/route.ts) qui n'a pas pu mener à la visio : la raison, et
  // le live quand l'élève le voit. « confirmer » n'a de sens qu'avec le live à rejoindre.
  const raison = retourRejoindreSchema.safeParse(valeur("rejoindre"));
  const live = idLiveSchema.safeParse(valeur("live"));
  const rejoindre = raison.success && (raison.data !== "confirmer" || live.success) ? { raison: raison.data, live: live.success ? live.data : null } : null;
  return { vue, mois, tag, rejoindre };
}

// La page change seule après l'envoi du rappel (tour d'une minute), à l'ouverture du lien, au début et à la fin de
// chaque live, et à la fermeture du lien ; toutes les minutes tant qu'un live en cours attend son lien de visio.
function Rafraichir({ evenements, maintenant }: { evenements: EvenementAffiche[]; maintenant: Date }) {
  const moments = evenements
    .filter((e) => e.etat !== "passe" || e.fin.getTime() + LIEN_APRES_MS > maintenant.getTime())
    .flatMap((e) =>
      [
        ...(e.rappel ? [new Date(e.rappel.envoi.getTime() + 65_000)] : []),
        new Date(e.debut.getTime() - LIEN_AVANT_MS),
        e.debut,
        e.fin,
        new Date(e.fin.getTime() + LIEN_APRES_MS),
      ].map((d) => d.toISOString()),
    );
  const attente = evenements.some((e) => e.etat === "direct" && !e.rejoindre);
  return <RafraichirAuxMoments moments={moments} rendue={maintenant.toISOString()} attente={attente} />;
}

export default function PageEvenements({ searchParams }: PageProps<"/evenements">) {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-carte px-page py-page">
      {/* L'en-tête vient avec le contenu (son bouton d'abonnement dépend de l'élève) ; le squelette le dessine déjà. */}
      <Suspense
        fallback={
          <>
            <Entete action={<Skeleton className="size-11 rounded-full @min-[560px]:h-10 @min-[560px]:w-[212px]" />} />
            <Squelette />
          </>
        }
      >
        <Contenu searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

// Le nom de la barre ; l'adresse reste /evenements. La règle du lien de la visio se dit une fois ici, plus sur chaque
// live, en une ligne au téléphone. À droite, le seul bouton de la page hors des lives : « Ajouter à mon agenda », nommé
// (2026-11-13 : plus de bouton icône à deviner).
function Entete({ action }: { action?: ReactNode }) {
  return <EntetePageEleve titre="Lives" chapo={<>Visio ouverte 15{INSECABLE}min avant</>} action={action} compacte />;
}

type TagDuFiltre = Awaited<ReturnType<typeof tagsDesLives>>[number];

// Barre d'outils, la même dans les trois vues : un seul contrôle segmenté « À venir · Passés · Calendrier » (ses icônes
// tombent sous 440 px de contenu, il ne passe jamais à la ligne), puis, dessous, le filtre par groupe seulement quand
// la vue affichée a des lives d'au moins deux groupes : sinon il ne filtre rien. L'abonnement est dans l'en-tête.
function Outils({ vue, mois, tag, tags }: { vue: Vue; mois: Date; tag: string | null; tags: TagDuFiltre[] }) {
  return (
    <div className="grid gap-3">
      <ControleSegmente
        etiquette="Lives à afficher"
        actif={vue}
        repli="compact"
        seuil={440}
        className="justify-self-start"
        elements={[
          { valeur: "a-venir", libelle: "À venir", icone: <CalendarClock strokeWidth={1.75} aria-hidden="true" />, href: adresseVue("a-venir", { tag }) },
          { valeur: "passes", libelle: "Passés", icone: <History strokeWidth={1.75} aria-hidden="true" />, href: adresseVue("passes", { tag }) },
          {
            valeur: "calendrier",
            libelle: "Calendrier",
            icone: <CalendarDays strokeWidth={1.75} aria-hidden="true" />,
            href: adresseVue("calendrier", { mois, tag }),
          },
        ]}
      />
      {tags.length > 1 ? <FiltreTags vue={vue} mois={mois} tag={tag} tags={tags} /> : null}
    </div>
  );
}

// Filtre par groupe d'accès (modèle `Tag` ; planche C, pastilles de tag), nommé pour l'élève « Filtrer les lives » (le mot
// « groupe d'accès » appartient à l'admin) : « Tous » puis une pastille par groupe, liens dans l'adresse ; la pastille
// choisie est enfoncée (voile jaune, contour encre à 40 %, aria-current), comme une bascule.
function FiltreTags({ vue, mois, tag, tags }: { vue: Vue; mois: Date; tag: string | null; tags: TagDuFiltre[] }) {
  const pastille =
    "relative cible-tactile inline-flex rounded-full transition-[background-color,box-shadow] duration-150 ease-fil hover:[&>span]:bg-hover aria-[current=true]:[&>span]:bg-choisi aria-[current=true]:[&>span]:shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--primary)_40%,transparent)]";
  return (
    <nav aria-label="Filtrer les lives" className="flex flex-wrap items-center gap-1.5">
      <Link href={adresseVue(vue, { mois })} scroll={false} aria-current={tag ? undefined : "true"} className={pastille}>
        <span className="inline-flex h-7 items-center rounded-full bg-surface-2 px-3 text-xs font-medium text-ink dark:bg-hover">Tous les lives</span>
      </Link>
      {tags.map((t) => (
        <Link key={t.cle} href={adresseVue(vue, { mois, tag: t.cle })} scroll={false} aria-current={tag === t.cle ? "true" : undefined} className={pastille}>
          <Tag nom={t.nom} couleur={t.couleur} className="h-7 px-3" />
        </Link>
      ))}
    </nav>
  );
}

async function Contenu({ searchParams }: { searchParams: PageProps<"/evenements">["searchParams"] }) {
  const brut = await searchParams;
  // Le mois courant dépend de l'heure de la requête : jamais calculé au rendu préalable.
  await connection();
  const { vue, mois, tag, rejoindre } = lireVue(brut);
  const maintenant = new Date();
  const utilisateur = await exigerUtilisateur();
  // Fonction Lives coupée (/admin/reglages/fonctions) : la page n'existe pas
  if (!(await fonctionActive("lives"))) notFound();
  const lienPage = new URL("/evenements", urlApp()).toString();
  // Tags du filtre : ceux des lives affichés (le mois du calendrier, sinon à venir et rediffusions).
  const lesTags = (evenements: EvenementAffiche[]) => tagsDesLives([...new Set(evenements.flatMap((e) => e.tags.map((t) => t.nom)))]);
  const filtrer = (evenements: EvenementAffiche[], tags: TagDuFiltre[]) => {
    const nom = tag ? tags.find((t) => t.cle === tag)?.nom : null;
    return nom ? evenements.filter((e) => e.tags.some((t) => t.nom === nom)) : evenements;
  };

  if (vue === "calendrier") {
    const { debut, fin } = bornesDuMois(mois);
    const [evenements, abonnement, prochain] = await Promise.all([
      evenementsDuMois(utilisateur, debut, new Date(fin.getTime() + 1)),
      adresseAbonnement(utilisateur.id),
      prochainLive(utilisateur),
    ]);
    const tags = await lesTags(evenements);
    // Un tag absent du mois n'est pas choisi : « Tous les lives » reste enfoncé.
    const filtre = tags.find((t) => t.cle === tag);
    return (
      <>
        <Entete action={<BoutonAbonnement adresse={abonnement} />} />
        {rejoindre ? <AvisRejoindre {...rejoindre} evenements={evenements} vue={vue} mois={mois} tag={tag} /> : null}
        <Outils vue={vue} mois={mois} tag={filtre ? tag : null} tags={tags} />
        <Rafraichir evenements={evenements} maintenant={maintenant} />
        <Calendrier
          mois={mois}
          evenements={filtrer(evenements, tags)}
          adresse={(m) => adresseVue("calendrier", { mois: m, tag })}
          lienPage={lienPage}
          prochain={prochain?.debut ?? null}
          masquerTag={filtre?.nom}
        />
      </>
    );
  }

  const [{ aVenir, passes, sansAcces }, abonnement] = await Promise.all([evenementsDuLecteur(utilisateur), adresseAbonnement(utilisateur.id)]);
  // Sans lives dans ses accès : le catalogue peut en vendre (lien seulement s'il y a quelque chose en vente), ou la
  // vitrine de la boutique Creem quand elle remplace le catalogue (2026-12-19, lib/creem.ts).
  const vitrine = sansAcces ? vitrineCreem() : null;
  const catalogue = sansAcces && !vitrine && (await catalogueOuvert().catch(() => false));
  // Sans lives dans ses accès, s'abonner ne servirait à rien : pas de bouton.
  const entete = <Entete action={sansAcces ? null : <BoutonAbonnement adresse={abonnement} />} />;
  if (!aVenir.length && !passes.length) {
    return (
      <>
        {entete}
        {rejoindre ? <AvisRejoindre {...rejoindre} evenements={[]} vue={vue} mois={mois} tag={tag} /> : null}
        <Outils vue={vue} mois={mois} tag={null} tags={[]} />
        <div className={cardVariants()}>
          {sansAcces ? (
            <EtatVide
              Icone={CalendarDays}
              titre="Aucun live pour vous"
              action={
                vitrine ? (
                  <LienVitrine href={vitrine} className={buttonVariants({ variant: "outline" })}>
                    Voir nos formations
                  </LienVitrine>
                ) : catalogue ? (
                  <Link href="/catalogue" className={buttonVariants({ variant: "outline" })}>
                    Voir le catalogue
                  </Link>
                ) : undefined
              }
            >
              Vos accès n’incluent pas de lives
            </EtatVide>
          ) : (
            <EtatVide Icone={CalendarDays} titre="Aucun live prévu">
              Les prochains lives arriveront ici
            </EtatVide>
          )}
        </div>
      </>
    );
  }

  // Le filtre ne propose que les groupes des lives de la vue affichée (deux au moins, sinon il ne filtre rien).
  const tags = await lesTags(vue === "passes" ? passes : aVenir);
  const filtre = tag ? tags.find((t) => t.cle === tag) : undefined;
  const venir = filtrer(aVenir, tags);
  const lesPasses = filtrer(passes, tags);
  // Un live en cours passe sur la scène, en tête (un moment d'apprentissage) ; la liste « À venir » garde les autres.
  const enDirect = venir.filter((e) => e.etat === "direct");
  const prochains = venir.filter((e) => e.etat !== "direct");
  // Le filtre ne trouve rien dans cet onglet : on le dit, avec de quoi en sortir.
  const tousLesLives = filtre ? (
    <Link href={adresseVue(vue)} className={buttonVariants({ variant: "outline" })}>
      Voir tous les lives
    </Link>
  ) : null;

  return (
    <>
      {entete}
      {rejoindre ? <AvisRejoindre {...rejoindre} evenements={[...aVenir, ...passes]} vue={vue} mois={mois} tag={tag} /> : null}
      <Outils vue={vue} mois={mois} tag={filtre ? tag : null} tags={tags} />
      <Rafraichir evenements={[...aVenir, ...passes]} maintenant={maintenant} />
      {vue === "a-venir" ? (
        <>
          {enDirect.length ? (
            <section aria-labelledby="en-direct">
              <h2 id="en-direct" className="sr-only">
                En direct
              </h2>
              {/* .dark : les jetons sombres sous la scène (tags, badge), la scène elle-même est la même dans les deux thèmes */}
              <Scene coins="panneau" lueur filet className="dark grid">
                {enDirect.map((e) => (
                  <LigneDirect key={e.id} e={e} masquerTag={filtre?.nom} />
                ))}
              </Scene>
            </section>
          ) : null}
          {prochains.length || !enDirect.length ? (
            <section aria-labelledby="a-venir" className="grid gap-3">
              <h2 id="a-venir" className="sr-only">
                À venir
              </h2>
              <div className={cardVariants()}>
                {prochains.length ? (
                  prochains.map((e) => <Ligne key={e.id} e={e} adresse={lienPage} masquerTag={filtre?.nom} />)
                ) : (
                  <EtatVide
                    Icone={CalendarDays}
                    titre={filtre ? `Aucun live à venir pour ${guillemets(filtre.nom)}` : "Aucun live prévu"}
                    className="py-8"
                    // Pas de « Voir les lives passés » : le segment Passés est juste au-dessus (2026-11-13)
                    action={tousLesLives}
                  >
                    Les prochains lives arriveront ici
                  </EtatVide>
                )}
              </div>
            </section>
          ) : null}
        </>
      ) : (
        <section aria-labelledby="passes" className="grid gap-3">
          <h2 id="passes" className="sr-only">
            Lives passés
          </h2>
          <div className={cardVariants()}>
            {lesPasses.length ? (
              lesPasses.map((e) => <Ligne key={e.id} e={e} adresse={lienPage} masquerTag={filtre?.nom} />)
            ) : (
              <EtatVide
                Icone={History}
                titre={filtre ? `Aucun live passé pour ${guillemets(filtre.nom)}` : "Aucun live passé"}
                className="py-8"
                action={tousLesLives}
              >
                Les lives passés restent ici 90{INSECABLE}jours
              </EtatVide>
            )}
          </div>
        </section>
      )}
    </>
  );
}

// Encart en tête de page quand « Rejoindre le live » n'a pas pu mener à la visio (app/lives/[id]/rejoindre/route.ts) :
// le lien n'est pas encore ouvert, le live est terminé, il est réservé à d'autres participants, son lien manque, ou une
// lecture a échoué (« Réessayer »). « confirmer » : le lien venait d'un autre site, rien n'a été noté ; « Rejoindre le
// live » repasse par la route depuis ce site, ce qui note la présence. Le live est nommé quand l'élève le voit ;
// « Fermer » retire l'encart de l'adresse. Lu par les lecteurs d'écran à l'arrivée (role="status").
function AvisRejoindre({
  raison,
  live,
  evenements,
  vue,
  mois,
  tag,
}: {
  raison: RetourRejoindre;
  live: string | null;
  evenements: EvenementAffiche[];
  vue: Vue;
  mois: Date;
  tag: string | null;
}) {
  const e = live ? evenements.find((x) => x.id === live) : undefined;
  const nom = e ? guillemets(e.titre) : "Ce live";
  // La page se recharge seule à l'ouverture du lien (Rafraichir) : utile à dire le jour même seulement.
  const aujourdhui = e ? bientot(e.debut) === "Aujourd’hui" : false;
  // Un <a> et pas un <Link> : la route note la présence, elle ne doit jamais être préchargée. Hors de la description de
  // l'encart, qui habille ses liens en liens de texte.
  const lienLive = (libelle: string, variante: "default" | "outline") =>
    live ? (
      <a href={lienRejoindre(live)} className={buttonVariants({ variant: variante, size: "sm" })}>
        <Radio data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
        {libelle}
      </a>
    ) : null;
  const salles = e?.salles ?? [];
  // La carte du live, juste en dessous, propose déjà ses salles
  if (raison === "choisir" && salles.length && vue === "a-venir") return null;
  const textes: Record<RetourRejoindre, { titre: string; texte: ReactNode; action?: ReactNode }> = {
    "pas-encore": {
      titre: "Le lien de la visio n’est pas encore ouvert",
      texte: e ? (
        <>
          {nom} commence {aujourdhui ? "" : `le ${jourComplet(e.debut)} `}à <span className="donnee text-ink">{heure(e.debut)}</span>
          {FINE}: le lien s’ouvre à <span className="donnee text-ink">{heure(new Date(e.debut.getTime() - LIEN_AVANT_MS))}</span>, 15{INSECABLE}min avant.
          {aujourdhui ? " La page se met à jour seule." : null}
        </>
      ) : (
        <>Il s’ouvre 15{INSECABLE}min avant le début. La page se met à jour seule.</>
      ),
    },
    termine: {
      titre: "Ce live est terminé",
      texte: e ? (
        <>
          {nom} s’est terminé à <span className="donnee text-ink">{heure(e.fin)}</span>.{" "}
          {e.rediffusion && !e.rediffusion.ouvreLe ? (
            <Link href={e.rediffusion.href} className="lien">
              Voir la rediffusion
            </Link>
          ) : e.rediffusion?.ouvreLe ? (
            `Sa rediffusion arrive le ${format(e.rediffusion.ouvreLe, "do MMMM", { locale: fr })}.`
          ) : null}
        </>
      ) : (
        <>Son lien de visio est refermé.</>
      ),
    },
    reserve: { titre: "Ce live est réservé à ses participants", texte: <>Il n’est ouvert qu’aux élèves inscrits à l’offre qui le propose.</> },
    "sans-lien": {
      titre: "Le lien de la visio n’est pas encore là",
      texte: (
        <>
          {e ? `${nom} n’a pas encore de lien de visio.` : "Ce live n’a pas encore de lien de visio."} L’équipe l’ajoute avant le début{FINE}: réessayez dans un
          instant.
        </>
      ),
    },
    erreur: {
      titre: "Le live n’a pas pu s’ouvrir",
      texte: <>Un souci de notre côté a empêché de vous mener à la visio{FINE}: réessayez dans un instant.</>,
      action: lienLive("Réessayer", "outline"),
    },
    confirmer: {
      titre: "Rejoindre le live",
      texte: (
        <>
          {e ? `Vous arrivez d’un autre site pour rejoindre ${nom}.` : "Vous arrivez d’un autre site pour rejoindre ce live."} Confirmez ici pour ouvrir la
          visio.
        </>
      ),
      action: lienLive("Rejoindre le live", "default"),
    },
    choisir: {
      titre: "Choisissez votre salle",
      texte: salles.length ? <>{nom}</> : <>Les salles de ce live ne sont pas ouvertes{FINE}: rechargez la page.</>,
      action:
        live && salles.length ? (
          <div className="flex flex-wrap gap-2">
            {salles.map((s) => (
              <a key={s.id} href={lienRejoindre(live, s.id)} className={buttonVariants({ variant: "outline", size: "sm" })}>
                <Radio data-icon="inline-start" strokeWidth={1.75} aria-hidden="true" />
                {typographie(s.libelle)}
              </a>
            ))}
          </div>
        ) : null,
    },
  };
  const { titre, texte, action } = textes[raison];
  const Icone =
    raison === "reserve" ? Lock : raison === "termine" || raison === "erreur" ? TriangleAlert : raison === "confirmer" || raison === "choisir" ? Radio : Info;
  return (
    <Alert variant={raison === "reserve" || raison === "erreur" ? "attention" : "info"} role="status">
      <Icone strokeWidth={1.75} aria-hidden="true" />
      <AlertTitle>{titre}</AlertTitle>
      <AlertDescription>{texte}</AlertDescription>
      {action ? <div className="col-start-2 mt-2.5">{action}</div> : null}
      <AlertAction>
        <Link
          href={adresseVue(vue, { mois, tag })}
          scroll={false}
          aria-label="Fermer ce message"
          className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
        >
          <X strokeWidth={1.75} aria-hidden="true" />
        </Link>
      </AlertAction>
    </Alert>
  );
}

// Live à plusieurs salles : un bouton par salle à la place de « Rejoindre le live », qui ne saurait pas laquelle ouvrir
function SallesLive({ e, scene = false }: { e: EvenementAffiche; scene?: boolean }) {
  const id = `salles-${e.id}`;
  return (
    <div role="group" aria-labelledby={id} className="grid w-full min-w-0 gap-2">
      <p id={id} className={cn("text-xs font-medium", scene ? "text-on-canvas-2" : "text-ink-3")}>
        Choisissez votre salle
        <span className="sr-only"> pour {guillemets(e.titre)}</span>
      </p>
      <div className="grid grid-cols-2 gap-2 @min-[560px]:flex @min-[560px]:flex-wrap">
        {e.salles.map((s) => (
          <a
            key={s.id}
            href={lienRejoindre(e.id, s.id)}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(buttonVariants({ variant: scene ? "jaune" : "outline" }), "min-w-0 px-3 last:odd:col-span-2")}
          >
            <span className="min-w-0 truncate">{typographie(s.libelle)}</span>
            <span className="sr-only"> (nouvel onglet)</span>
          </a>
        ))}
      </div>
    </div>
  );
}

// Rediffusion d'un live passé, dans la méta : durée en minutes et en mono (« 58 min », The Counted Is Mono Rule). Sans
// rediffusion, rien (2026-11-13) : l'exception à dire est la rediffusion disponible, pas son absence sur chaque ligne.
function Rediffusion({ r }: { r: NonNullable<EvenementAffiche["rediffusion"]> }) {
  if (r.ouvreLe) return <>Rediffusion le {format(r.ouvreLe, "do MMMM", { locale: fr })}</>;
  const duree = formaterMinutes(r.dureeSecondes);
  return (
    <>
      Rediffusion
      {duree ? (
        <>
          {" · "}
          <span className="tabular-nums">{duree}</span>
        </>
      ) : null}
    </>
  );
}

// Surtitre d'un live à venir : « Aujourd'hui » en pastille jaune (le courant, texte noir sur jaune), sinon « Demain »,
// « Dans 3 jours » en surtitre. Passé : rien, le segment « Passés » le dit déjà (une mention par écran).
function Quand({ e }: { e: EvenementAffiche }) {
  if (e.etat === "passe") return null;
  const quand = bientot(e.debut);
  return quand === "Aujourd’hui" ? <Badge variant="default">{quand}</Badge> : <span className="surtitre">{quand}</span>;
}

// Méta d'un live : heure en mono (lue avec le jour complet), lieu ou rediffusion. `scene` : sur la scène, encre claire.
function Meta({ e, scene = false }: { e: EvenementAffiche; scene?: boolean }) {
  const passe = e.etat === "passe";
  return (
    <div className={cn("texte-meta flex flex-wrap gap-x-3.5 gap-y-1", scene ? "text-on-canvas-2" : "text-ink-3")}>
      <span className="inline-flex items-center gap-1.5">
        <Clock className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
        <span className="sr-only">{jourComplet(e.debut)}, </span>
        <span className={cn("donnee font-semibold", scene ? "text-on-canvas" : passe ? "text-ink-2" : "text-ink")}>{horaire(e.debut, e.fin)}</span>
      </span>
      {passe ? (
        e.rediffusion ? (
          <span className="inline-flex items-center gap-1.5">
            <MonitorPlay className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
            <Rediffusion r={e.rediffusion} />
          </span>
        ) : null
      ) : (
        <span className="inline-flex items-center gap-1.5">
          <Video className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
          {e.lieu}
        </span>
      )}
    </div>
  );
}

// Live en cours, sur la scène : tuile corail, badge « En direct », titre de 24 px en encre claire, et « Rejoindre le
// live » en jaune plein (action principale sur la scène), icône radio animée ; sans lien de visio, le bouton reste à sa
// place, inactif, et la note dit ce qui se passe (la page se recharge seule chaque minute). `masquerTag` : le groupe du
// filtre en cours, que la ligne ne répète pas.
function LigneDirect({ e, masquerTag }: { e: EvenementAffiche; masquerTag?: string }) {
  return (
    <article
      id={`evenement-${e.id}`}
      className="grid scroll-mt-20 grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3.5 gap-y-3.5 border-t border-canvas-line px-[clamp(16px,3.5cqi,32px)] py-[clamp(16px,3.5cqi,30px)] first:border-t-0 @min-[720px]/scene:grid-cols-[60px_minmax(0,1fr)_auto] @min-[720px]/scene:items-center @min-[720px]/scene:gap-x-5"
    >
      <TuileDate date={e.debut} direct taille="compacte" className="@min-[720px]/scene:hidden" />
      <TuileDate date={e.debut} direct className="hidden @min-[720px]/scene:grid" />
      <div className="grid min-w-0 gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <BadgeDirect />
          {e.tags
            .filter((t) => t.nom !== masquerTag)
            .map((t) => (
              <Tag key={t.nom} nom={t.nom} couleur={t.couleur} />
            ))}
        </div>
        <h3 className="text-lg leading-snug font-semibold text-pretty text-on-canvas @min-[720px]/scene:text-2xl">{e.titre}</h3>
        <Meta e={e} scene />
        {e.description ? <p className="line-clamp-2 max-w-texte text-sm text-on-canvas-2 @min-[720px]/scene:line-clamp-none">{e.description}</p> : null}
      </div>
      <div className="col-span-2 grid gap-2 @min-[720px]/scene:col-span-1 @min-[720px]/scene:justify-items-end">
        {e.rejoindre ? (
          <>
            <span role="status" className="sr-only">
              Le lien de la visio de {guillemets(e.titre)} est disponible.
            </span>
            {/* Un <a> et pas un <Link> : la route note la présence, elle ne doit jamais être préchargée. */}
            {e.salles.length ? (
              <SallesLive e={e} scene />
            ) : (
              <a
                href={e.rejoindre}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(buttonVariants({ variant: "jaune" }), "w-full @min-[720px]/scene:w-auto")}
              >
                <Radio className="icone-arcs size-[18px]" strokeWidth={1.75} aria-hidden="true" />
                Rejoindre le live
                <span className="sr-only"> (nouvel onglet)</span>
              </a>
            )}
          </>
        ) : (
          <>
            <button type="button" disabled className={cn(buttonVariants({ variant: "jaune" }), "w-full @min-[720px]/scene:w-auto")}>
              <Radio className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
              Rejoindre le live
            </button>
            <span className="text-xs text-on-canvas-2">Le lien arrive. La page se met à jour seule.</span>
          </>
        )}
      </div>
    </article>
  );
}

// Ligne d'un live à venir ou passé : tuile date noire (éteinte sur papier gris une fois passé), quand et tags, titre,
// heure en mono et lieu, puis l'action de son état : « Me rappeler » et le bouton icône d'agenda (menu), « Rejoindre le
// live » dès que le lien s'ouvre, « Voir la rediffusion » une fois passé. `masquerTag` : le groupe du filtre en cours,
// que la ligne ne répète pas.
function Ligne({ e, adresse, masquerTag }: { e: EvenementAffiche; adresse: string; masquerTag?: string }) {
  const passe = e.etat === "passe";
  const tags = e.tags.filter((t) => t.nom !== masquerTag);
  return (
    <article
      id={`evenement-${e.id}`}
      className="grid scroll-mt-20 grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3.5 gap-y-3 border-t border-line px-ligne py-3.5 first:border-t-0 @min-[880px]:grid-cols-[60px_minmax(0,1fr)_auto] @min-[880px]:items-center @min-[880px]:gap-x-5 @min-[880px]:py-[18px]"
    >
      <TuileDate date={e.debut} passe={passe} taille="compacte" className="@min-[880px]:hidden" />
      <TuileDate date={e.debut} passe={passe} className="hidden @min-[880px]:grid" />

      <div className="grid min-w-0 gap-1.5">
        {!passe || tags.length ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <Quand e={e} />
            {tags.map((t) => (
              <Tag key={t.nom} nom={t.nom} couleur={t.couleur} />
            ))}
          </div>
        ) : null}
        <h3 className={cn("titre-carte", passe ? "text-ink-2" : "text-ink")}>{e.titre}</h3>
        <Meta e={e} />
        {e.description && !passe ? <p className="mt-0.5 line-clamp-2 max-w-texte text-sm text-ink-2 @min-[880px]:line-clamp-none">{e.description}</p> : null}
        {/* Tag qui recueille des thèmes pour ses lives : la proposition se fait dans l'espace du tag, sous ce live. */}
        {e.proposerTheme ? (
          <Link href={e.proposerTheme} className="lien relative cible-tactile mt-0.5 inline-flex items-center gap-1.5 justify-self-start text-sm font-medium">
            <MessageSquarePlus className="size-4 flex-none" strokeWidth={1.75} aria-hidden="true" />
            Proposer un thème
            <span className="sr-only"> pour {guillemets(e.titre)}</span>
          </Link>
        ) : null}
      </div>

      {/* Passé sans rediffusion à voir : pas de colonne d'action (pas de vide sous la ligne). Au téléphone, les actions
          passent sous le texte, à côté de la tuile : « Me rappeler » et le bouton d'agenda tiennent sur une ligne. */}
      {passe && !e.rejoindre && !(e.rediffusion && !e.rediffusion.ouvreLe) ? null : (
        <div className="col-start-2 grid justify-items-start gap-1.5 @min-[880px]:col-start-3 @min-[880px]:justify-items-end">
          {e.rejoindre ? (
            <>
              <span role="status" className="sr-only">
                Le lien de la visio de {guillemets(e.titre)} est disponible.
              </span>
              {e.salles.length ? (
                <SallesLive e={e} />
              ) : (
                <a href={e.rejoindre} target="_blank" rel="noopener noreferrer" className={buttonVariants()}>
                  <Radio strokeWidth={1.75} aria-hidden="true" />
                  Rejoindre le live
                  <span className="sr-only"> (nouvel onglet)</span>
                </a>
              )}
              <span className="text-xs text-ink-3">
                {passe ? "Terminé à " : "Commence à "}
                <span className="font-medium text-ink-2 tabular-nums">{heure(passe ? e.fin : e.debut)}</span>
              </span>
            </>
          ) : passe ? (
            e.rediffusion && !e.rediffusion.ouvreLe ? (
              <Link href={e.rediffusion.href} className={buttonVariants({ variant: "outline" })}>
                <Play strokeWidth={1.75} aria-hidden="true" />
                Voir la rediffusion
              </Link>
            ) : null
          ) : (
            <RappelLive
              key={`${e.rappel?.etat}-${e.rappel?.modifiable}-${e.rappel?.envoi.toISOString()}`}
              evenementId={e.id}
              titre={e.titre}
              etat={e.rappel?.etat ?? "aucun"}
              envoi={(e.rappel?.envoi ?? e.debut).toISOString()}
              modifiable={e.rappel?.modifiable ?? false}
              className="@min-[880px]:justify-end"
              voisin={<AgendaLive id={e.id} titre={e.titre} debut={e.debut.toISOString()} fin={e.fin.toISOString()} adresse={adresse} />}
            />
          )}
        </div>
      )}
    </article>
  );
}

// Squelette aux dimensions de la liste : le contrôle segmenté, puis les lignes avec leur tuile date.
function Squelette() {
  return (
    <>
      {/* Le contrôle segmenté seul : le filtre par groupe ne s'affiche pas toujours, il n'est pas réservé. */}
      <div className="grid gap-3" aria-hidden="true">
        <Skeleton className="h-[38px] w-[300px] max-w-full rounded-controle" />
      </div>
      <div className="grid gap-3" aria-busy="true">
        <p className="sr-only" role="status">
          Chargement des lives…
        </p>
        <div className={cardVariants()}>
          {[0, 1, 2].map((i) => (
            <div key={i} className="grid grid-cols-[60px_minmax(0,1fr)] gap-5 border-t border-line px-ligne py-[18px] first:border-t-0">
              <Skeleton className="h-[71px] w-[60px] rounded-tuile" />
              <div className="grid content-start gap-2">
                <Skeleton className="h-[22px] w-28 rounded-full" />
                <Skeleton className="h-5 w-72 max-w-full" />
                <Skeleton className="h-3.5 w-40" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
