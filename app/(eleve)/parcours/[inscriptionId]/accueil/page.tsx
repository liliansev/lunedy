import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { dateLongue } from "@/components/eleve/format";
import { Etat } from "@/components/etat";
import { ContenuMarkdown } from "@/components/lecon/contenu-markdown";
import { AccepterReglement } from "@/components/qualiopi/accepter-reglement";
import { EnteteEtape } from "@/components/qualiopi/entete-etape";
import { suiteEtape } from "@/components/qualiopi/textes-parcours";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { lireReglagesQualiopi } from "@/lib/qualiopi/organisme";
import { parcoursInscription } from "@/lib/qualiopi/parcours";
import { exigerUtilisateur } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Livret d’accueil" };

// Le Markdown des réglages commence souvent par son propre titre (« # Règlement intérieur ») : sous le titre de section
// du même nom, il se lirait deux fois. Un premier titre identique à celui de la section est retiré.
const comparable = (t: string) => t.normalize("NFC").replace(/[’']/g, "'").trim().toLowerCase();
function sansTitreRepete(source: string, titre: string) {
  const premier = source.match(/^\s*#{1,6}\s+(.+?)\s*#*\s*(?:\r?\n|$)/);
  return premier && comparable(premier[1]) === comparable(titre) ? source.slice(premier[0].length) : source;
}

// Livret d'accueil et règlement intérieur de l'organisme (réglages Qualiopi, en Markdown, rendus comme une leçon), puis
// la case qui les fait accepter (indicateur 9). Une fois acceptés : la date, et la suite du parcours.
export default async function PageAccueil({ params }: PageProps<"/parcours/[inscriptionId]/accueil">) {
  const { inscriptionId } = await params;
  const utilisateur = await exigerUtilisateur();
  await connection();
  const [parcours, reglages] = await Promise.all([parcoursInscription(utilisateur.id, inscriptionId), lireReglagesQualiopi()]);
  const etape = parcours?.etapes.find((e) => e.cle === "accueil");
  if (!parcours || !etape) notFound();

  const { livretMd, reglementMd } = reglages;
  const titre = livretMd && reglementMd ? "Livret d’accueil et règlement intérieur" : livretMd ? "Livret d’accueil" : "Règlement intérieur";
  const libelle =
    livretMd && reglementMd
      ? "J’ai lu le livret d’accueil et j’accepte le règlement intérieur"
      : livretMd
        ? "J’ai lu le livret d’accueil"
        : "J’ai lu et j’accepte le règlement intérieur";
  const suite = parcours.prochaine;

  return (
    <main className="grid mx-auto w-full max-w-page-formulaire content-start gap-carte px-page py-page">
      <EnteteEtape parcours={parcours} titre={titre} />

      {livretMd ? (
        <section aria-labelledby="titre-livret" className="grid gap-3">
          <h2 id="titre-livret" className="titre-section">
            Livret d’accueil
          </h2>
          <Card className="px-5 py-5 sm:px-6 [&_[data-markdown]>h2:first-child]:mt-0">
            <ContenuMarkdown source={sansTitreRepete(livretMd, "Livret d’accueil")} />
          </Card>
        </section>
      ) : null}
      {reglementMd ? (
        <section aria-labelledby="titre-reglement" className="grid gap-3">
          <h2 id="titre-reglement" className="titre-section">
            Règlement intérieur
          </h2>
          <Card className="px-5 py-5 sm:px-6 [&_[data-markdown]>h2:first-child]:mt-0">
            <ContenuMarkdown source={sansTitreRepete(reglementMd, "Règlement intérieur")} />
          </Card>
        </section>
      ) : null}

      <Card className="gap-4 px-5 py-5 sm:px-6">
        {etape.faiteLe ? (
          <>
            <Etat ton="succes">{`Accepté le ${dateLongue(etape.faiteLe)}`}</Etat>
            {suite?.href ? (
              <Link href={suite.href} className={cn(buttonVariants({ variant: "outline" }), "self-start")}>
                {suiteEtape(suite)}
                <ArrowRight data-icon="inline-end" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            ) : null}
          </>
        ) : (
          <AccepterReglement inscriptionId={parcours.id} libelle={libelle} />
        )}
      </Card>
    </main>
  );
}
