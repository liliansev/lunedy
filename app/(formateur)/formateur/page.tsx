import { ArrowRight, CalendarCheck, ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { EntetePage } from "@/components/admin/entete-page";
import { heure, jourSemaine, periode, plageHoraire } from "@/components/admin/qualiopi/sessions/format";
import { EtatVide } from "@/components/etat-vide";
import { Etat } from "@/components/etat";
import { SqueletteMesSessions } from "@/components/formateur/squelettes";
import { Scene } from "@/components/scene";
import { buttonVariants } from "@/components/ui/button";
import { cardVariants } from "@/components/ui/card";
import type { EtatSession } from "@/lib/qualiopi/sessions";
import { mesSessions, type SessionFormateur } from "@/lib/qualiopi/formateur";
import { exigerFormateur } from "@/lib/session";
import { formaterNombre, INSECABLE, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Mes sessions" };

const GROUPES: { cle: EtatSession; titre: string }[] = [
  { cle: "en_cours", titre: "En cours" },
  { cle: "a_venir", titre: "À venir" },
  { cle: "passee", titre: "Passées" },
];

// Accueil de l'espace formateur : les sessions confiées au compte, en cours, à venir puis passées, avec la formation,
// les dates, le nombre de stagiaires, le prochain créneau et les créneaux à signer maintenant. Le chapô ne parle que
// d'une exception (des créneaux à signer) ; le titre suffit sinon.
export default function PageMesSessions() {
  return (
    <main className="mx-auto grid w-full max-w-page-fiche grid-cols-1 content-start gap-5 px-4 py-contenu sm:px-5">
      <Suspense fallback={<SqueletteMesSessions />}>
        <MesSessions />
      </Suspense>
    </main>
  );
}

async function MesSessions() {
  const utilisateur = await exigerFormateur();
  await connection();
  const maintenant = new Date();
  const sessions = await mesSessions(utilisateur.id, maintenant);
  const aSigner = sessions.reduce((t, s) => t + s.aSigner, 0);
  const urgente = sessions.find((s) => s.creneauASigner);

  return (
    <>
      <EntetePage
        titre="Mes sessions"
        description={
          aSigner ? `${formaterNombre(aSigner)}${INSECABLE}${aSigner > 1 ? "créneaux à signer maintenant" : "créneau à signer maintenant"}` : undefined
        }
      />
      {urgente?.creneauASigner ? <CreneauASigner s={urgente} creneau={urgente.creneauASigner} maintenant={maintenant} /> : null}
      {sessions.length ? (
        GROUPES.map((g) => {
          // À venir : dans l'ordre où elles arrivent ; passées : les plus récentes d'abord
          const lignes = sessions.filter((s) => s.etat === g.cle);
          if (!lignes.length) return null;
          return (
            <section key={g.cle} aria-labelledby={`groupe-${g.cle}`} className="grid grid-cols-1 gap-2.5">
              <h2 id={`groupe-${g.cle}`} className="titre-carte text-ink">
                {g.titre} <span className="text-sm font-normal text-ink-3 tabular-nums">{formaterNombre(lignes.length)}</span>
              </h2>
              <div className={cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong")}>
                <ul>
                  {(g.cle === "passee" ? lignes.toReversed() : lignes).map((s) => (
                    <LigneSession key={s.id} s={s} maintenant={maintenant} />
                  ))}
                </ul>
              </div>
            </section>
          );
        })
      ) : (
        <div className={cn(cardVariants(), "dark:border-line-strong")}>
          <EtatVide Icone={CalendarCheck} titre="Aucune session confiée">
            L’organisme vous ajoutera à ses sessions
          </EtatVide>
        </div>
      )}
    </>
  );
}

// La signature qui attend ce formateur, sur la couverture violette : une seule par écran
function CreneauASigner({ s, creneau, maintenant }: { s: SessionFormateur; creneau: NonNullable<SessionFormateur["creneauASigner"]>; maintenant: Date }) {
  const jour = creneau.debut <= maintenant && creneau.fin >= maintenant ? "En cours" : jourSemaine(creneau.debut);
  return (
    <Scene reliure coins="panneau">
      <section aria-labelledby="titre-a-signer" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-4 @min-[560px]:p-5">
        <div className="grid min-w-0 flex-[1_1_14rem] gap-1">
          <p className="texte-meta text-on-canvas-2 tabular-nums">
            {jour}, {plageHoraire(creneau.debut, creneau.fin)}
          </p>
          <h2 id="titre-a-signer" className="titre-section text-on-canvas">
            {creneau.intitule ? typographie(creneau.intitule) : "Créneau à signer"}
          </h2>
          <p className="texte-meta text-on-canvas-2">{typographie(s.nom)}</p>
        </div>
        <Link href={`/formateur/sessions/${s.id}?onglet=emargement`} className={cn(buttonVariants({ variant: "jaune" }), "@max-[430px]/scene:w-full")}>
          Signer l’émargement
          <ArrowRight strokeWidth={1.75} aria-hidden="true" />
        </Link>
      </section>
    </Scene>
  );
}

// Une session en trois lignes au plus : son nom et ce qu'elle attend, la formation et les dates, puis les stagiaires et le
// prochain créneau. Le lieu et la modalité se lisent dans la session.
function LigneSession({ s, maintenant }: { s: SessionFormateur; maintenant: Date }) {
  const suite = s.prochain
    ? s.prochain.debut <= maintenant
      ? `créneau en cours jusqu’à${INSECABLE}${heure(s.prochain.fin)}`
      : `prochain créneau ${jourSemaine(s.prochain.debut)}, ${plageHoraire(s.prochain.debut, s.prochain.fin)}`
    : s.etat !== "passee"
      ? "aucun créneau prévu"
      : null;
  return (
    <li className="border-t border-line first:border-t-0">
      <Link
        href={`/formateur/sessions/${s.id}`}
        className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-ligne py-3 anneau-dedans transition-colors hover:bg-hover focus-visible:bg-hover"
      >
        <div className="grid min-w-0 grid-cols-1 gap-0.5">
          <div className="flex min-w-0 items-baseline justify-between gap-3">
            <span className="min-w-0 truncate text-[0.9375rem] leading-snug font-semibold text-ink">{typographie(s.nom)}</span>
            {s.aSigner ? (
              <Etat ton="attention" className="flex-none">
                {`${formaterNombre(s.aSigner)}${INSECABLE}à signer`}
              </Etat>
            ) : null}
          </div>
          {/* La formation sous le nom de la session, jamais au-dessus */}
          <p className="texte-meta grid min-w-0 grid-cols-1 text-ink-2 @min-[560px]:flex @min-[560px]:gap-3">
            <span className="min-w-0 truncate">{typographie(s.formation)}</span>
            <span className="flex-none text-ink-3 tabular-nums">{periode(s.debut, s.fin)}</span>
          </p>
          <p className="texte-meta flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-ink-3">
            <span className="tabular-nums">
              {`${formaterNombre(s.stagiaires)}${INSECABLE}${s.stagiaires > 1 ? "stagiaires" : "stagiaire"}`}
              {suite ? `, ${suite}` : ""}
            </span>
            {s.manques ? <Etat ton="creux">{s.manques > 1 ? `${formaterNombre(s.manques)} créneaux non signés` : "1 créneau non signé"}</Etat> : null}
          </p>
        </div>
        <ChevronRight className="size-4 text-ink-3 transition-transform group-hover:translate-x-0.5" strokeWidth={1.75} aria-hidden="true" />
      </Link>
    </li>
  );
}
