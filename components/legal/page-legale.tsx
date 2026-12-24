import type { ReactNode } from "react";
import { CadrePublic } from "@/components/auth/cadre-public";
import { Card } from "@/components/ui/card";
import { typographie } from "@/lib/typographie";
import type { Organisme } from "@/lib/validations/qualiopi";

// Gabarit des pages légales d'une installation en marque blanche (CGV, politique de confidentialité), sous /connexion
// (publiques sans toucher au proxy). Le texte est écrit dans la page ; l'identité de la société vient des réglages de
// l'administration (Reglages.organisme, lib/qualiopi/organisme.ts), le contact de lib/reglages.ts.

export type Ligne = { terme: string; valeur: ReactNode };
export type Section = { titre: string; paragraphes?: string[]; lignes?: Ligne[]; liste?: string[] };

export function PageLegale({ surtitre, titre, miseAJour, sections }: { surtitre: string; titre: string; miseAJour: string; sections: Section[] }) {
  return (
    <CadrePublic fond="papier" className="max-w-page-formulaire" sansAide>
      <header className="grid gap-2">
        <p className="surtitre text-ink-3">{surtitre}</p>
        <h1 className="titre-page text-balance">{titre}</h1>
        <p className="texte-meta text-ink-3">{typographie(`Dernière mise à jour : ${miseAJour}.`)}</p>
      </header>
      {sections.map((s, i) => (
        <section key={s.titre} aria-labelledby={`legal-${i}`} className="grid gap-3">
          <h2 id={`legal-${i}`} className="titre-section text-balance">
            {s.titre}
          </h2>
          {s.lignes?.length ? (
            <Card className="gap-0 py-0">
              <dl className="grid">
                {s.lignes.map((l) => (
                  <div key={l.terme} className="grid gap-1 border-t border-line px-5 py-3.5 first:border-t-0">
                    <dt className="texte-meta text-ink-3">{l.terme}</dt>
                    <dd className="min-w-0 text-ink">{typeof l.valeur === "string" ? typographie(l.valeur) : l.valeur}</dd>
                  </div>
                ))}
              </dl>
            </Card>
          ) : null}
          {s.paragraphes?.map((p) => (
            <p key={p} className="max-w-texte text-pretty text-ink-2">
              {typographie(p)}
            </p>
          ))}
          {s.liste?.length ? (
            <ul className="grid max-w-texte list-disc gap-1 pl-5 text-ink-2">
              {s.liste.map((p) => (
                <li key={p} className="text-pretty">
                  {typographie(p)}
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ))}
    </CadrePublic>
  );
}

// Identité de la société, telle que réglée dans l'administration ; à défaut, le nom de la marque.
export function identiteSociete(organisme: Organisme, nomMarque: string) {
  const nom = organisme.raisonSociale || nomMarque;
  const adresse = [organisme.adresse, [organisme.codePostal, organisme.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const representant = [organisme.representantNom, organisme.representantQualite].filter(Boolean).join(", ");
  const lignes: Ligne[] = [
    { terme: "Société", valeur: nom },
    ...(adresse ? [{ terme: "Siège", valeur: adresse }] : []),
    ...(organisme.siret ? [{ terme: "SIRET", valeur: organisme.siret }] : []),
    ...(representant ? [{ terme: "Représentant légal", valeur: representant }] : []),
  ];
  return { nom, lignes };
}
