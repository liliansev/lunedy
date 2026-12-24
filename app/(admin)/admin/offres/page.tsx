import { Archive, ChevronRight, ShoppingBag } from "lucide-react";
import { clientStripe } from "@/lib/stripe";
import { creemActif } from "@/lib/creem";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { z } from "zod";
import { EntetePage } from "@/components/admin/entete-page";
import { ControleSegmente } from "@/components/controle-segmente";
import { inscritsSurPlaces, periodeProgramme } from "@/components/admin/offres/affichage";
import { verdictListe } from "@/components/admin/offres/bilan";
import { NouvelleOffre } from "@/components/admin/offres/fenetres";
import { CADRE, SqueletteOffres } from "@/components/admin/offres/squelettes";
import { Etat } from "@/components/etat";
import { EtatVide } from "@/components/etat-vide";
import { Tag } from "@/components/tag";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { exigerAdmin } from "@/lib/session";
import { finDesInscriptions } from "@/lib/validations/offres";
import { FINE, formaterNombre, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { listeOffresAdmin, type OffreListee } from "@/lib/vitrines";

export const metadata: Metadata = { title: "Offres" };

// `?vue=archivees` : les offres archivées ; sinon les actives.
const vueSchema = z.enum(["actives", "archivees"]).catch("actives");

export default function PageOffres({ searchParams }: PageProps<"/admin/offres">) {
  return (
    // Page tableau, comme Élèves et Groupes d'accès.
    <main className="grid mx-auto w-full max-w-page-tableau content-start gap-5 px-4 py-contenu sm:px-5">
      <Suspense fallback={<SqueletteOffres />}>
        <Offres searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

// Vente d'une offre : le verdict de l'en-tête de sa page (verdictListe, components/admin/offres/bilan.ts), une seule
// vérité pour la liste et la page (2026-11-13, à la place des colonnes Vitrine, Formules et Inscriptions qui se
// contredisaient : « 2 en vente » d'une offre terminée). En vente avec une fin des inscriptions : la date, en dessous.
function Vente({ offre, venteDisponible }: { offre: OffreListee; venteDisponible: boolean }) {
  const verdict = verdictListe(offre, { venteDisponible });
  const fin = offre.ventes.ouvertes && offre.ventes.fin && !offre.archiveeLe ? finDesInscriptions(offre.ventes.fin) : null;
  return (
    <span className="grid min-w-0 justify-items-start gap-0.5">
      <Etat ton={verdict.ton} detail={verdict.detail} className="max-w-full flex-wrap gap-y-0.5 whitespace-normal">
        {verdict.libelle}
      </Etat>
      {fin ? <span className="texte-meta text-ink-3">Inscriptions jusqu’au {fin}</span> : null}
    </span>
  );
}

function Programme({ offre }: { offre: OffreListee }) {
  const periode = periodeProgramme(offre.debut, offre.fin);
  return periode ? <span className="text-ink-2">{periode}</span> : <span className="text-ink-3">Sans dates</span>;
}

// Groupes d'accès que l'offre donne, en pastilles ; aucun : le verdict le dit déjà (« Pas en vente, à régler : Accès »).
// Un seul groupe du nom de l'offre (« Offre de démonstration » et sa pastille « Offre de démonstration ») : rien, la
// pastille répéterait le nom (2026-11-13).
const sansAccents = (texte: string) => texte.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();
function TagsDonnes({ offre, className }: { offre: OffreListee; className?: string }) {
  if (!offre.tags.length) return null;
  if (offre.tags.length === 1 && sansAccents(offre.tags[0].nom) === sansAccents(offre.nom)) return null;
  return (
    <span className={cn("flex min-w-0 flex-wrap gap-1", className)}>
      <span className="sr-only">Donne{FINE}:</span>
      {offre.tags.map((t) => (
        <Tag key={t.id} nom={t.nom} couleur={t.couleur} signe className="max-w-full" />
      ))}
    </span>
  );
}

// Liste des offres (ce que l'élève achète, lib/vitrines.ts) : onglets « Actives » et « Archivées » avec leurs compteurs,
// puis nom et groupes donnés, vente (le verdict de la page de l'offre), inscrits sur places et dates du programme.
// Chaque ligne mène à la page de l'offre.
async function Offres({ searchParams }: Pick<PageProps<"/admin/offres">, "searchParams">) {
  await exigerAdmin();
  // Inscriptions terminées ou non : l'état dépend de l'heure de la requête.
  await connection();
  const brut = (await searchParams).vue;
  const vue = vueSchema.parse(Array.isArray(brut) ? brut[0] : brut);
  const toutes = await listeOffresAdmin();
  const archivees = toutes.filter((o) => o.archiveeLe);
  const offres = vue === "archivees" ? archivees : toutes.filter((o) => !o.archiveeLe);
  const lien = (o: OffreListee) => `/admin/offres/${o.id}`;
  // Clé de l'installation pour l'organisme unique, compte relié par Connect pour un organisme du registre
  const venteDisponible = clientStripe() !== null || creemActif();
  // Aucune offre du tout : le seul bouton est celui de l'état vide (pas de doublon dans l'en-tête).
  const aucune = toutes.length === 0;

  return (
    <>
      {/* Total : les compteurs du contrôle segmenté le disent (Actives, Archivées) ; la définition, une ligne */}
      <EntetePage
        titre="Offres"
        description="Ce que les élèves achètent"
        action={aucune ? undefined : <NouvelleOffre />}
        filtres={
          aucune ? undefined : (
            <ControleSegmente
              etiquette="Offres à afficher"
              intitule="Offres"
              actif={vue}
              elements={[
                { valeur: "actives", libelle: "Actives", compteur: formaterNombre(toutes.length - archivees.length), href: "/admin/offres" },
                { valeur: "archivees", libelle: "Archivées", compteur: formaterNombre(archivees.length), href: "/admin/offres?vue=archivees" },
              ]}
            />
          )
        }
      />

      {offres.length ? (
        <>
          {/* Étroit : une carte par offre, toute la carte mène à sa page */}
          <ul className={cn(CADRE, "grid gap-px bg-line @min-[760px]:hidden")} aria-label="Offres">
            {offres.map((o) => (
              <li key={o.id} className="relative grid gap-2.5 bg-surface px-ligne py-3.5">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="grid min-w-0 flex-1 gap-1.5">
                    <Link href={lien(o)} className="w-fit max-w-full truncate text-sm font-medium after:absolute after:inset-0 hover:text-accent-text">
                      {typographie(o.nom)}
                    </Link>
                    <TagsDonnes offre={o} />
                  </div>
                  <ChevronRight className="mt-0.5 size-4 flex-none text-ink-3" strokeWidth={1.75} aria-hidden="true" />
                </div>
                <dl className="texte-meta grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5">
                  {/* Même ordre que les colonnes du tableau */}
                  <dt className="text-ink-3">Vente</dt>
                  <dd className="min-w-0">
                    <Vente offre={o} venteDisponible={venteDisponible} />
                  </dd>
                  <dt className="text-ink-3">Inscrits</dt>
                  <dd className="donnee text-ink">{inscritsSurPlaces(o.ventes)}</dd>
                  <dt className="text-ink-3">Programme</dt>
                  <dd>
                    <Programme offre={o} />
                  </dd>
                </dl>
              </li>
            ))}
          </ul>

          {/* Large : une ligne par offre, toute la ligne ouvre sa page */}
          <div className={cn(CADRE, "hidden @min-[760px]:block")}>
            <Table etiquette="Offres" className="table-fixed">
              <colgroup>
                <col className="w-[36%]" />
                <col />
                <col className="w-[96px]" />
                <col className="hidden w-[200px] @min-[1040px]:table-column" />
                <col className="w-[44px]" />
              </colgroup>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead scope="col">Offre</TableHead>
                  <TableHead scope="col">Vente</TableHead>
                  <TableHead scope="col" className="text-right">
                    Inscrits
                  </TableHead>
                  <TableHead scope="col" className="hidden @min-[1040px]:table-cell">
                    Programme
                  </TableHead>
                  <TableHead scope="col">
                    <span className="sr-only">Ouvrir</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {offres.map((o) => (
                  <TableRow key={o.id} className="group/ligne relative">
                    <TableCell>
                      <div className="grid min-w-0 justify-items-start gap-1.5">
                        <Link
                          href={lien(o)}
                          className="max-w-full truncate text-sm font-medium transition-colors after:absolute after:inset-0 hover:text-accent-text"
                        >
                          {typographie(o.nom)}
                        </Link>
                        <TagsDonnes offre={o} />
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      <Vente offre={o} venteDisponible={venteDisponible} />
                    </TableCell>
                    <TableCell className="text-right">
                      <span className="donnee text-ink">{inscritsSurPlaces(o.ventes)}</span>
                    </TableCell>
                    <TableCell className="texte-meta hidden whitespace-normal @min-[1040px]:table-cell">
                      <Programme offre={o} />
                    </TableCell>
                    <TableCell className="text-right">
                      <ChevronRight
                        className="ml-auto size-4 text-ink-3 transition-[translate,color] duration-200 ease-fil group-hover/ligne:translate-x-[3px] group-hover/ligne:text-accent-text"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      ) : vue === "archivees" ? (
        <div className={cn(CADRE, "max-w-page-formulaire")}>
          <EtatVide Icone={Archive} titre="Aucune offre archivée">
            Archivée, une offre sort de la vente
          </EtatVide>
        </div>
      ) : (
        <div className={cn(CADRE, "max-w-page-formulaire")}>
          <EtatVide
            Icone={ShoppingBag}
            titre={aucune ? "Aucune offre pour l’instant" : "Aucune offre active"}
            action={aucune ? <NouvelleOffre variante="vide" /> : undefined}
          >
            Une offre donne des groupes d’accès à l’achat
          </EtatVide>
        </div>
      )}
    </>
  );
}
