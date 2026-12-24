import { ArrowLeft, ArrowRight, CalendarDays, Plus, Users, Wrench } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { BoutonCopier } from "@/components/admin/copier";
import { buttonVariants } from "@/components/admin/controles";
import { dateColonne } from "@/components/admin/date-colonne";
import { EntetePage } from "@/components/admin/entete-page";
import { MenuGroupe } from "@/components/admin/espace-tag/afficher-en-tant-que";
import { heureParis, jourSemaine, ORIGINE_ACCES, Partie, pluriel, Section } from "@/components/admin/espace-tag/affichage";
import { GrillePresence } from "@/components/admin/espace-tag/grille-presence";
import { AccesLives } from "@/components/admin/espace-tag/acces-lives";
import { ReglagesBootcamp } from "@/components/admin/espace-tag/reglages-bootcamp";
import { SqueletteEspaceTag } from "@/components/admin/espace-tag/squelette";
import { CopierAdressesSansSujet, SujetsProjet } from "@/components/admin/espace-tag/sujets-projet";
import { ThemesProposes } from "@/components/admin/espace-tag/themes-proposes";
import { Etat } from "@/components/etat";
import { OngletsVolets } from "@/components/onglets-volets";
import { EtatVide } from "@/components/etat-vide";
import { BoutonModifierGroupe } from "@/components/admin/tags";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { adresseEspace, type EspaceTag, espaceTag, nomTag } from "@/lib/bootcamp-admin";
import { partiesParis } from "@/lib/heure-paris";
import { initiales, teinteAvatar } from "@/lib/initiales";
import { fonctionActive } from "@/lib/fonctions";
import { exigerAdmin, utilisateurCourant } from "@/lib/session";
import { formationsRattachables, listeTagsAdmin } from "@/lib/tags";
import { FINE, formaterNombre, guillemets, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { adresseEleves, premier } from "@/lib/validations/eleves";

// Titre de l'onglet au nom du groupe d'accès ; un visiteur qui n'est pas admin n'apprend rien.
export async function generateMetadata({ params }: PageProps<"/admin/groupes/[id]">): Promise<Metadata> {
  const utilisateur = await utilisateurCourant();
  if (utilisateur?.role !== "ADMIN") return { title: "Groupe d’accès" };
  const nom = await nomTag((await params).id);
  return { title: nom ? `${nom} · Groupe d’accès` : "Groupe d’accès" };
}

// Lives passés montrés dans « Contenu » : les plus récents, le reste se lit dans la page Lives.
const LIVES_PASSES_VISIBLES = 3;
// Participants montrés : les derniers arrivés ; tous se lisent (et se filtrent) dans la liste des élèves.
const PARTICIPANTS_VISIBLES = 20;

export default function PageTag({ params, searchParams }: PageProps<"/admin/groupes/[id]">) {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-5 px-4 py-contenu sm:px-5">
      <Link href="/admin/groupes" className="cible-tactile relative inline-flex w-fit items-center gap-2 text-sm text-ink-2 transition-colors hover:text-ink">
        <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
        Groupes d’accès
      </Link>
      <Suspense fallback={<SqueletteEspaceTag />}>
        <EspaceDuTag params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

// Page d'un groupe d'accès (modèle `Tag`, nom historique : un bootcamp, une formation, des lives), en trois volets
// (`?onglet=`) : ce qu'il ouvre, les réglages du bootcamp et ce qui en découle (présence, sujets de projet, thèmes
// proposés), puis ses élèves (même compte que la liste
// des groupes : élèves seulement, lib/bootcamp-admin.ts).
async function EspaceDuTag({ params, searchParams }: Pick<PageProps<"/admin/groupes/[id]">, "params" | "searchParams">) {
  await exigerAdmin();
  // Lives commencés, à venir, date limite : tout dépend de l'heure de la requête.
  await connection();
  const [{ id }, recherche] = await Promise.all([params, searchParams]);
  const [tag, groupes, formations, lives] = await Promise.all([espaceTag(id), listeTagsAdmin(), formationsRattachables(), fonctionActive("lives")]);
  if (!tag) notFound();
  const n = tag.participants.length;
  const groupe = groupes.find((g) => g.id === tag.id);
  const modifiable = groupe
    ? { id: groupe.id, cle: groupe.cle, nom: groupe.nom, couleur: groupe.couleur, formations: groupe.formations.map((f) => f.id), offres: groupe.offres }
    : null;

  return (
    <>
      {/* Le nom une seule fois : le point de sa couleur à côté du titre (la pastille répétait le titre). */}
      <EntetePage
        titre={
          <span className="inline-flex max-w-full items-center gap-2.5">
            <i
              className="size-[7px] flex-none rounded-full bg-(--tag)"
              style={{ "--tag": `var(--tag-${tag.couleur.toLowerCase()})` } as React.CSSProperties}
              aria-hidden="true"
            />
            <span className="min-w-0">{tag.nom}</span>
          </span>
        }
        total={n}
        unite={pluriel(n, "élève")}
        action={
          modifiable ? (
            <BoutonModifierGroupe tag={modifiable} formations={formations} autres={groupes.map((g) => ({ id: g.id, nom: g.nom, couleur: g.couleur }))} />
          ) : null
        }
        menu={<MenuGroupe tagId={tag.id} />}
        description={
          // Une ligne à toutes les tailles : l'adresse se coupe au bout (entière au survol), jamais sous la clé ; au
          // téléphone, la clé seule (l'adresse de l'espace n'est que /espaces/ suivi de la clé)
          <span className="flex min-w-0 items-center gap-x-4">
            <span className="inline-flex shrink-0 items-center gap-1">
              Clé <span className="donnee text-ink-2">{tag.cle}</span>
              <BoutonCopier valeur={tag.cle} libelle={`Copier la clé ${tag.cle}`} confirmation="Clé copiée." />
            </span>
            {/* L'adresse ne se coupe jamais au milieu de la clé : coupée au bout s'il le faut, entière au survol */}
            <span className="inline-flex min-w-0 items-center gap-1 @max-[560px]:hidden">
              <span className="shrink-0">Espace{FINE}:</span>
              <span className="donnee truncate text-ink-2" title={adresseEspace(tag.cle)}>
                {adresseEspace(tag.cle)}
              </span>
            </span>
          </span>
        }
      />

      {/* Trois volets (2026-12-11, « trop d'informations, il faut défiler ») : ce que le groupe ouvre, le bootcamp et ce
          qui en découle, ses élèves. Les anciennes ancres (#tag-participants…) ouvrent leur volet. */}
      <OngletsVolets
        etiquette="Volets du groupe"
        initial={premier(recherche.onglet)}
        volets={[
          {
            cle: "contenu",
            libelle: "Contenu",
            contenu: (
              <>
                <Section id="tag-contenu" titre="Contenu" titreCache>
                  <Formations tag={tag} />
                  {/* Lives coupés dans les réglages (Fonctions) : ni lives, ni accès aux lives, ni présence, ni thèmes */}
                  {lives ? <Lives tag={tag} /> : null}
                  <Exercices tag={tag} />
                </Section>

                {lives ? (
                  <Section id="tag-acces-lives" titre="Accès aux lives" description="Ses élèves voient les lives sans groupe">
                    <AccesLives tagId={tag.id} nom={tag.nom} actif={tag.accesLives} />
                  </Section>
                ) : null}
              </>
            ),
          },
          {
            cle: "bootcamp",
            libelle: "Bootcamp",
            contenu: (
              <>
                <Section id="tag-bootcamp" titre="Bootcamp" titreCache description="En plus, dans l’espace des élèves">
                  <ReglagesBootcamp
                    tagId={tag.id}
                    lives={lives}
                    valeurs={{
                      suiviPresence: tag.suiviPresence,
                      themesLives: tag.themesLives,
                      sujetProjet: tag.sujetProjet,
                      consigneSujet: tag.consigneSujet ?? "",
                      sujetAvantJour: tag.sujetAvant ? partiesParis(tag.sujetAvant).jour : "",
                      sujetAvantHeure: tag.sujetAvant ? partiesParis(tag.sujetAvant).heure : "",
                    }}
                  />
                </Section>

                {lives && tag.suiviPresence ? <Presence tag={tag} /> : null}
                {tag.sujetProjet ? <Sujets tag={tag} /> : null}
                {lives && tag.themesLives ? <Themes tag={tag} /> : null}
              </>
            ),
          },
          {
            cle: "eleves",
            libelle: "Élèves",
            compteur: n,
            contenu: (
              <Section
                id="tag-participants"
                titre="Élèves"
                titreCache
                description={
                  n > PARTICIPANTS_VISIBLES
                    ? `Les ${PARTICIPANTS_VISIBLES} derniers arrivés, sur ${formaterNombre(n)}`
                    : "Ceux qui ont un accès actif au groupe"
                }
                action={
                  n ? (
                    <Link
                      href={adresseEleves({ tag: tag.cle, filtre: "actifs" })}
                      className="cible-tactile lien relative inline-flex items-center gap-1.5 text-sm font-medium"
                    >
                      Dans la liste des élèves
                      <ArrowRight className="size-4" strokeWidth={1.75} aria-hidden="true" />
                    </Link>
                  ) : null
                }
              >
                <Participants tag={tag} />
              </Section>
            ),
          },
        ]}
      />
    </>
  );
}

function Formations({ tag }: { tag: EspaceTag }) {
  return (
    <Partie titre="Formations" compte={tag.formations.length}>
      {tag.formations.length ? (
        <ul className="grid pb-1.5">
          {tag.formations.map((f) => (
            <li key={f.id} className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border-t border-line px-4 py-2.5">
              <div className="grid min-w-0 gap-0.5">
                <Link
                  href={`/admin/formations/${f.id}`}
                  className="truncate text-sm font-semibold transition-colors after:absolute after:inset-0 hover:text-accent-text"
                >
                  {typographie(f.titre)}
                </Link>
                <span className="texte-meta text-ink-3">
                  <span className="donnee text-xs text-ink-2">{formaterNombre(f.lecons)}</span> {pluriel(f.lecons, "leçon")}
                  {f.publiees !== f.lecons ? (
                    <>
                      , <span className="donnee text-xs text-ink-2">{formaterNombre(f.publiees)}</span> {pluriel(f.publiees, "publiée")}
                    </>
                  ) : null}
                  {" · "}
                  {f.exercices ? (
                    <>
                      <span className="donnee text-xs text-ink-2">{formaterNombre(f.exercices)}</span> {pluriel(f.exercices, "livrable")} à rendre
                    </>
                  ) : (
                    "aucun livrable à rendre"
                  )}
                </span>
              </div>
              {f.statut === "PUBLIEE" ? <Etat ton="succes">Publiée</Etat> : <Etat ton="creux">Brouillon</Etat>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="texte-meta border-t border-line px-4 py-3 text-ink-3">
          Aucune{FINE}: choisissez-les dans {guillemets("Modifier")}
        </p>
      )}
    </Partie>
  );
}

type Live = EspaceTag["lives"]["aVenir"][number];

// Un live : jour et heure de Paris en mono, titre, puis ce que les participants en ont fait (présents, thèmes).
function LigneLive({ live, tag, passe }: { live: Live; tag: EspaceTag; passe?: boolean }) {
  const { maintenant } = tag;
  const commence = live.debut <= maintenant;
  const direct = commence && live.fin >= maintenant;
  const presents = commence && (tag.suiviPresence || live.presents > 0);
  return (
    <li className="grid gap-x-4 gap-y-0.5 border-t border-line px-4 py-2.5 @min-[560px]:grid-cols-[236px_minmax(0,1fr)_auto] @min-[560px]:items-center">
      <span className={cn("donnee text-[0.8125rem]", passe ? "text-ink-3" : "text-ink-2")}>
        {jourSemaine(live.debut, maintenant)} · {heureParis(live.debut)}
        {FINE}–{FINE}
        {heureParis(live.fin)}
      </span>
      <span className="flex min-w-0 items-center gap-2">
        {direct ? <Etat ton="direct">En direct</Etat> : null}
        <span className={cn("line-clamp-2 text-sm @min-[560px]:line-clamp-1", passe ? "text-ink-2" : "font-medium text-ink")}>{typographie(live.titre)}</span>
      </span>
      <span className="texte-meta flex flex-wrap gap-x-3 text-ink-3 @min-[560px]:justify-end">
        {presents ? (
          <span>
            <span className="donnee text-xs text-ink-2">{formaterNombre(live.presents)}</span> {pluriel(live.presents, "présent")}
          </span>
        ) : null}
        {live.themes ? (
          <span>
            <span className="donnee text-xs text-ink-2">{formaterNombre(live.themes)}</span> {pluriel(live.themes, "thème")}
            {live.themesATraiter ? `, ${formaterNombre(live.themesATraiter)} à traiter` : ""}
          </span>
        ) : null}
      </span>
    </li>
  );
}

function Lives({ tag }: { tag: EspaceTag }) {
  const { aVenir, passes } = tag.lives;
  const visibles = passes.slice(0, LIVES_PASSES_VISIBLES);
  return (
    <Partie
      titre="Lives"
      compte={aVenir.length + passes.length}
      action={
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Link href="/admin/evenements" className="cible-tactile lien relative text-sm font-medium">
            Tous les lives
          </Link>
          {/* La page Lives ouvre « Nouveau live » avec ce groupe déjà choisi dans « Groupes d'accès qui voient ce live » */}
          <Link href={`/admin/evenements?nouveau=${encodeURIComponent(tag.cle)}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Plus strokeWidth={1.75} aria-hidden="true" />
            Ajouter un live
          </Link>
        </div>
      }
    >
      {aVenir.length || passes.length ? (
        <div className="grid pb-1.5">
          <p className="surtitre border-t border-line px-4 pt-2.5 pb-1.5">À venir</p>
          {aVenir.length ? (
            <ul className="grid">
              {aVenir.map((l) => (
                <LigneLive key={l.id} live={l} tag={tag} />
              ))}
            </ul>
          ) : (
            <p className="texte-meta border-t border-line px-4 py-2.5 text-ink-3">Aucun live à venir pour ce groupe</p>
          )}
          {visibles.length ? (
            <>
              <p className="surtitre border-t border-line px-4 pt-2.5 pb-1.5">
                Passés
                {passes.length > visibles.length ? ` · ${formaterNombre(visibles.length)} sur ${formaterNombre(passes.length)}` : ""}
              </p>
              <ul className="grid">
                {visibles.map((l) => (
                  <LigneLive key={l.id} live={l} tag={tag} passe />
                ))}
              </ul>
            </>
          ) : null}
        </div>
      ) : (
        // Vide : une ligne, comme les exercices (pas de grande tuile au milieu de la carte)
        <p className="texte-meta border-t border-line px-4 py-3 text-ink-3">
          {tag.accesLives ? "Aucun live réservé à ce groupe. Ses élèves voient les lives ouverts à tous." : "Aucun live pour ce groupe"}
        </p>
      )}
    </Partie>
  );
}

function Exercices({ tag }: { tag: EspaceTag }) {
  const n = tag.depotsEnAttente;
  return (
    <Partie
      titre="Livrables à corriger"
      action={
        n ? (
          <Link href="/admin/ateliers" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Wrench strokeWidth={1.75} aria-hidden="true" />
            Corriger
          </Link>
        ) : null
      }
    >
      <p className="texte-meta border-t border-line px-4 py-3 text-ink-2">
        {n ? (
          <>
            <span className="donnee text-ink">{formaterNombre(n)}</span> {pluriel(n, "livrable")} {n > 1 ? "attendent" : "attend"} une correction
          </>
        ) : (
          <span className="text-ink-3">Aucun livrable en attente</span>
        )}
      </p>
    </Partie>
  );
}

function Presence({ tag }: { tag: EspaceTag }) {
  const { lives, lignes, cases } = tag.presence;
  return (
    <Section id="tag-presence" titre="Présence aux lives" description={`Noté au clic sur «${FINE}Rejoindre${FINE}», ou à la main`}>
      {!lignes.length ? (
        <EtatVide Icone={Users} titre="Aucun élève pour l’instant" className="py-8">
          Elle se remplit avec les accès
        </EtatVide>
      ) : !lives.length ? (
        <EtatVide Icone={CalendarDays} titre="Aucun live commencé" className="py-8">
          Elle se note dès le début du live
        </EtatVide>
      ) : (
        <GrillePresence tagId={tag.id} lives={lives} lignes={lignes} cases={cases} maintenant={tag.maintenant} />
      )}
    </Section>
  );
}

function Sujets({ tag }: { tag: EspaceTag }) {
  const { lignes, sansSujet } = tag.sujets;
  // Une ligne sous le titre : la date limite. Les sujets à valider (ce qui attend l'admin) en pastille à côté du titre ;
  // le statut de chacun se lit sur sa ligne.
  const aValider = lignes.filter((l) => l.sujet?.statut === "EN_ATTENTE").length;
  const limite = tag.sujetAvant ? `${jourSemaine(tag.sujetAvant, tag.maintenant)} à ${heureParis(tag.sujetAvant)}` : null;
  return (
    <Section
      id="tag-sujets"
      titre="Sujets de projet"
      description={
        limite ? (
          <>
            {tag.sujetAvant && tag.sujetAvant < tag.maintenant ? "Date limite passée" : "Date limite"}
            {FINE}: {limite}
          </>
        ) : (
          "Pas de date limite"
        )
      }
      compteur={
        aValider ? (
          <Badge variant="jaune">
            <span className="font-mono tabular-nums">{formaterNombre(aValider)}</span> à valider
          </Badge>
        ) : null
      }
      action={<CopierAdressesSansSujet adresses={sansSujet} />}
    >
      <SujetsProjet lignes={lignes} sujetAvant={tag.sujetAvant} maintenant={tag.maintenant} />
    </Section>
  );
}

function Themes({ tag }: { tag: EspaceTag }) {
  const { aVenir, passes, aTraiter } = tag.themes;
  return (
    <Section
      id="tag-themes"
      titre="Thèmes proposés"
      description="Proposés sous chaque live à venir"
      compteur={
        aTraiter ? (
          <Badge variant="jaune">
            <span className="font-mono tabular-nums">{formaterNombre(aTraiter)}</span> à traiter
          </Badge>
        ) : null
      }
    >
      <ThemesProposes aVenir={aVenir} passes={passes} maintenant={tag.maintenant} />
    </Section>
  );
}

function Participants({ tag }: { tag: EspaceTag }) {
  const { participants, places } = tag;
  if (!participants.length) {
    return (
      <EtatVide Icone={Users} titre="Aucun élève pour l’instant" className="py-8">
        Par un achat ou un accès donné
      </EtatVide>
    );
  }
  const doubles = places - participants.length;
  // Les derniers arrivés d'abord, 20 au plus : au-delà, la liste des élèves filtrée par ce groupe (recherche, tri, pages).
  const visibles = participants.toReversed().slice(0, PARTICIPANTS_VISIBLES);
  return (
    <div className="grid">
      <div
        className="surtitre hidden grid-cols-[minmax(0,1fr)_128px_128px] gap-x-4 border-b border-line bg-surface-2 px-4 py-2.5 @min-[640px]:grid"
        aria-hidden="true"
      >
        <span>Élève</span>
        <span>Inscrit le</span>
        <span>Origine</span>
      </div>
      <ul aria-label={`Élèves du groupe ${tag.nom}`} className="grid">
        {visibles.map((p) => (
          <li
            key={p.id}
            className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border-b border-line px-4 py-2.5 last:border-b-0 hover:bg-hover @min-[640px]:grid-cols-[minmax(0,1fr)_128px_128px]"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <Avatar aria-hidden="true" className="size-[30px] flex-none">
                <AvatarFallback className={cn("text-[0.71875rem]", teinteAvatar(p.nom))}>{initiales(p.nom)}</AvatarFallback>
              </Avatar>
              <div className="grid min-w-0">
                <Link
                  href={`/admin/eleves/${p.id}`}
                  className="truncate text-sm font-semibold transition-colors after:absolute after:inset-0 hover:text-accent-text"
                >
                  {p.nom}
                </Link>
                <span className="texte-meta truncate text-ink-3">{p.email}</span>
              </div>
            </div>
            <span className="grid justify-items-end text-right @min-[640px]:contents">
              <span className="@min-[640px]:text-left">
                <span className="sr-only">Inscrit le </span>
                <span className="donnee text-ink-2">{dateColonne(p.inscritLe)}</span>
              </span>
              <span className="texte-meta text-ink-3 @min-[640px]:text-left @min-[640px]:text-ink-2">
                <span className="sr-only">Origine{FINE}: </span>
                {p.origines.map((o) => ORIGINE_ACCES[o]).join(", ")}
                {p.places > 1 ? ` · ${p.places} accès` : ""}
              </span>
            </span>
          </li>
        ))}
      </ul>
      {doubles > 0 ? (
        <p className="texte-meta border-t border-line px-4 py-2.5 text-ink-3">
          {doubles > 1 ? `${doubles} accès en double` : "Un accès en double"} (un élève qui a le groupe deux fois, acheté puis donné)
        </p>
      ) : null}
    </div>
  );
}
