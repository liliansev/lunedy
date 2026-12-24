import { CalendarCheck, ChevronRight, ClipboardList, MapPin, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { EntetePage } from "@/components/admin/entete-page";
import { BoutonNouvelleSession } from "@/components/admin/qualiopi/sessions/fenetre-session";
import { periode, taux } from "@/components/admin/qualiopi/sessions/format";
import { SqueletteListeSessions } from "@/components/admin/qualiopi/sessions/squelettes";
import { ControleSegmente } from "@/components/controle-segmente";
import { EtatVide } from "@/components/etat-vide";
import { Etat } from "@/components/etat";
import { cardVariants } from "@/components/ui/card";
import { partiesParis } from "@/lib/heure-paris";
import { type EtatSession, formateursChoix, formationsChoix, listeSessions, type SessionListe } from "@/lib/qualiopi/sessions";
import { exigerAdmin } from "@/lib/session";
import { formaterNombre, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { premier } from "@/lib/validations/eleves";
import { LIBELLES_MODALITE } from "@/lib/validations/qualiopi";

export const metadata: Metadata = { title: "Sessions" };

const VUES: { cle: EtatSession; param: string; libelle: string; vide: string }[] = [
  { cle: "en_cours", param: "en-cours", libelle: "En cours", vide: "Aucune session en cours" },
  { cle: "a_venir", param: "a-venir", libelle: "À venir", vide: "Aucune session à venir" },
  { cle: "passee", param: "passees", libelle: "Passées", vide: "Aucune session passée" },
];

// Sessions de formation (pack Qualiopi) : une cohorte datée d'une formation, ses stagiaires, son émargement et ses
// questionnaires. Liste par état (contrôle segmenté « En cours · À venir · Passées », `?vue=`), une ligne par session.
export default function PageSessions({ searchParams }: PageProps<"/admin/sessions">) {
  return (
    <main className="grid mx-auto w-full max-w-page-fiche content-start gap-5 px-4 py-contenu sm:px-5">
      <Suspense fallback={<SqueletteListeSessions />}>
        <Sessions searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Sessions({ searchParams }: Pick<PageProps<"/admin/sessions">, "searchParams">) {
  await exigerAdmin();
  await connection();
  const [sessions, formations, comptes, recherche] = await Promise.all([listeSessions(), formationsChoix(), formateursChoix(), searchParams]);
  const formateurs = comptes.map((c) => ({ id: c.id, nom: c.name, email: c.email, admin: c.role === "ADMIN" }));
  const parEtat = (e: EtatSession) => sessions.filter((s) => s.etat === e);
  // Sans choix dans l'adresse : la première vue qui a des sessions (en cours, puis à venir, puis passées)
  const demandee = VUES.find((v) => v.param === premier(recherche.vue));
  const vue = demandee ?? VUES.find((v) => parEtat(v.cle).length) ?? VUES[0]!;
  // Les sessions à venir dans l'ordre où elles arrivent ; les autres, les plus récentes d'abord
  const lignes = vue.cle === "a_venir" ? parEtat(vue.cle).toReversed() : parEtat(vue.cle);
  const jourParDefaut = partiesParis(new Date()).jour;
  const vide = !sessions.length;

  return (
    <>
      <EntetePage
        titre="Sessions"
        description={vide ? undefined : "Cohortes datées, stagiaires et preuves"}
        action={vide ? null : <BoutonNouvelleSession entete formations={formations} formateurs={formateurs} jourParDefaut={jourParDefaut} />}
        filtres={
          vide ? undefined : (
            <ControleSegmente
              etiquette="Sessions à afficher"
              actif={vue.param}
              elements={VUES.map((v) => ({
                valeur: v.param,
                libelle: v.libelle,
                compteur: formaterNombre(parEtat(v.cle).length),
                href: `/admin/sessions?vue=${v.param}`,
              }))}
            />
          )
        }
      />

      {vide ? (
        <div className={cn(cardVariants(), "dark:border-line-strong")}>
          <EtatVide
            Icone={CalendarCheck}
            titre="Aucune session pour l’instant"
            action={formations.length ? <BoutonNouvelleSession formations={formations} formateurs={formateurs} jourParDefaut={jourParDefaut} /> : null}
          >
            {formations.length ? "Datez une cohorte de stagiaires" : "Créez d’abord une formation"}
          </EtatVide>
        </div>
      ) : (
        <div className={cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong")}>
          {lignes.length ? (
            <ul aria-label={`Sessions ${vue.libelle.toLowerCase()}`}>
              {lignes.map((s) => (
                <LigneSession key={s.id} s={s} />
              ))}
            </ul>
          ) : (
            <EtatVide Icone={CalendarCheck} titre={vue.vide} className="py-8">
              {null}
            </EtatVide>
          )}
        </div>
      )}
    </>
  );
}

function LigneSession({ s }: { s: SessionListe }) {
  return (
    <li className="border-t border-line first:border-t-0">
      <Link
        href={`/admin/sessions/${s.id}`}
        className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-ligne py-4 anneau-dedans transition-colors hover:bg-hover focus-visible:bg-hover"
      >
        <div className="grid min-w-0 gap-1">
          <span className="titre-carte min-w-0 truncate text-ink">{typographie(s.nom)}</span>
          <span className="texte-meta flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-ink-3">
            <span className="min-w-0 truncate text-ink-2">{typographie(s.formation.titre)}</span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">{periode(s.debut, s.fin)}</span>
            <span aria-hidden="true">·</span>
            <span>{LIBELLES_MODALITE[s.modalite]}</span>
          </span>
          <span className="texte-meta flex flex-wrap items-center gap-x-3.5 gap-y-1 text-ink-3">
            <span className="inline-flex items-center gap-1.5">
              <Users className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>
                <span className="donnee text-ink-2">{formaterNombre(s.inscrits)}</span> {s.inscrits > 1 ? "inscrits" : "inscrit"}
              </span>
            </span>
            {s.attendus ? (
              <span className="inline-flex items-center gap-1.5">
                <ClipboardList className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>
                  <span className="donnee text-ink-2">{taux(s.remplis, s.attendus)}</span> des questionnaires remplis
                </span>
              </span>
            ) : s.inscrits ? (
              <Etat ton="creux">Aucun questionnaire actif</Etat>
            ) : null}
            {s.lieu ? (
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <MapPin className="size-3.5 flex-none" strokeWidth={1.75} aria-hidden="true" />
                <span className="min-w-0 truncate">{typographie(s.lieu)}</span>
              </span>
            ) : null}
          </span>
        </div>
        <ChevronRight className="size-4 text-ink-3 transition-transform group-hover:translate-x-0.5" strokeWidth={1.75} aria-hidden="true" />
      </Link>
    </li>
  );
}
