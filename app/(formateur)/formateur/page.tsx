import { CalendarCheck, ChevronRight, MapPin, Signature, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { EntetePage } from "@/components/admin/entete-page";
import { jourSemaine, periode, plageHoraire } from "@/components/admin/qualiopi/sessions/format";
import { EtatVide } from "@/components/etat-vide";
import { Etat } from "@/components/etat";
import { SqueletteMesSessions } from "@/components/formateur/squelettes";
import { Badge } from "@/components/ui/badge";
import { cardVariants } from "@/components/ui/card";
import type { EtatSession } from "@/lib/qualiopi/sessions";
import { mesSessions, type SessionFormateur } from "@/lib/qualiopi/formateur";
import { exigerFormateur } from "@/lib/session";
import { formaterNombre, INSECABLE, typographie } from "@/lib/typographie";
import { cn } from "@/lib/utils";
import { LIBELLES_MODALITE } from "@/lib/validations/qualiopi";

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

  return (
    <>
      <EntetePage
        titre="Mes sessions"
        description={
          aSigner ? `${formaterNombre(aSigner)}${INSECABLE}${aSigner > 1 ? "créneaux à signer maintenant" : "créneau à signer maintenant"}` : undefined
        }
      />
      {sessions.length ? (
        GROUPES.map((g) => {
          // À venir : dans l'ordre où elles arrivent ; passées : les plus récentes d'abord
          const lignes = sessions.filter((s) => s.etat === g.cle);
          if (!lignes.length) return null;
          return (
            <section key={g.cle} aria-labelledby={`groupe-${g.cle}`} className="grid grid-cols-1 gap-2.5">
              <h2 id={`groupe-${g.cle}`} className="titre-carte text-ink">
                {g.titre} <span className="donnee text-sm font-normal text-ink-3">{formaterNombre(lignes.length)}</span>
              </h2>
              <div className={cn(cardVariants({ variant: "cadre" }), "dark:border-line-strong")}>
                <ul>
                  {(g.cle === "passee" ? lignes.toReversed() : lignes).map((s) => (
                    <LigneSession key={s.id} s={s} />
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

function LigneSession({ s }: { s: SessionFormateur }) {
  return (
    <li className="border-t border-line first:border-t-0">
      <Link
        href={`/formateur/sessions/${s.id}`}
        className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-ligne py-4 anneau-dedans transition-colors hover:bg-hover focus-visible:bg-hover"
      >
        <div className="grid min-w-0 grid-cols-1 gap-1.5">
          <span className="titre-carte min-w-0 truncate text-ink">{typographie(s.nom)}</span>
          {/* La formation sous le nom de la session, jamais au-dessus */}
          <span className="texte-meta flex flex-wrap items-center gap-x-3.5 gap-y-1 text-ink-3">
            <span className="min-w-0 text-ink-2">{typographie(s.formation)}</span>
            <span className="donnee text-ink-2">{periode(s.debut, s.fin)}</span>
            <Badge variant="neutre">{LIBELLES_MODALITE[s.modalite]}</Badge>
            {s.lieu ? (
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <MapPin className="size-3.5 flex-none" strokeWidth={1.75} aria-hidden="true" />
                <span className="min-w-0 truncate">{typographie(s.lieu)}</span>
              </span>
            ) : null}
          </span>
          <span className="texte-meta flex flex-wrap items-center gap-x-3.5 gap-y-1 text-ink-3">
            <span className="inline-flex items-center gap-1.5">
              <Users className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span className="donnee text-ink-2">{formaterNombre(s.stagiaires)}</span> {s.stagiaires > 1 ? "stagiaires" : "stagiaire"}
            </span>
            {s.prochain ? (
              <span>
                Prochain créneau{INSECABLE}: <span className="donnee text-ink-2">{jourSemaine(s.prochain.debut)}</span>,{" "}
                <span className="donnee text-ink-2">{plageHoraire(s.prochain.debut, s.prochain.fin)}</span>
              </span>
            ) : s.etat !== "passee" ? (
              <span>Aucun créneau prévu</span>
            ) : null}
            {s.aSigner ? (
              <Etat ton="attention">
                <span className="inline-flex items-center gap-1">
                  <Signature className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                  {formaterNombre(s.aSigner)} à signer
                </span>
              </Etat>
            ) : null}
            {s.manques ? <Etat ton="creux">{s.manques > 1 ? `${formaterNombre(s.manques)} créneaux non signés` : "1 créneau non signé"}</Etat> : null}
          </span>
        </div>
        <ChevronRight className="size-4 text-ink-3 transition-transform group-hover:translate-x-0.5" strokeWidth={1.75} aria-hidden="true" />
      </Link>
    </li>
  );
}
