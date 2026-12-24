import { Mail } from "lucide-react";
import { Card } from "@/components/ui/card";
import { FINE, typographie } from "@/lib/typographie";
import type { Organisme } from "@/lib/validations/qualiopi";

// Contacts des référents et mentions de l'organisme de formation, au pied des pages publiques Qualiopi (programme,
// indicateurs). Le numéro de déclaration d'activité porte la mention légale (art. L. 6352-12 du code du travail).

const REFERENTS = [
  { cle: "referentPedagogique", libelle: "Référent pédagogique" },
  { cle: "referentAdministratif", libelle: "Référent administratif" },
  { cle: "referentHandicap", libelle: "Référent handicap" },
] as const;

export function ContactsReferents({ organisme }: { organisme: Organisme }) {
  const referents = REFERENTS.map((r) => ({ ...r, ...organisme[r.cle] })).filter((r) => r.nom || r.email);
  if (!referents.length) return null;
  return (
    <section aria-labelledby="titre-contacts" className="grid gap-3">
      <h2 id="titre-contacts" className="titre-section">
        Contacts
      </h2>
      <Card className="gap-0 py-0">
        <ul className="grid">
          {referents.map((r) => (
            <li key={r.cle} className="grid gap-0.5 border-t border-line px-5 py-3.5 first:border-t-0">
              <span className="texte-meta text-ink-3">{r.libelle}</span>
              {r.nom ? <span className="font-medium text-ink">{r.nom}</span> : null}
              {r.email ? (
                <a href={`mailto:${r.email}`} className="lien relative inline-flex cible-tactile w-fit items-center gap-1.5 text-sm break-all">
                  <Mail className="size-3.5 flex-none" strokeWidth={1.75} aria-hidden="true" />
                  {r.email}
                </a>
              ) : null}
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}

export function MentionsOrganisme({ organisme }: { organisme: Organisme }) {
  const adresse = [organisme.adresse, [organisme.codePostal, organisme.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  if (!organisme.raisonSociale && !organisme.nda && !organisme.siret) return null;
  return (
    <section aria-label="Organisme de formation" className="texte-meta grid gap-1 text-pretty text-ink-3">
      {organisme.raisonSociale ? <p className="font-medium text-ink-2">{organisme.raisonSociale}</p> : null}
      {adresse ? <p>{adresse}</p> : null}
      {organisme.siret ? (
        <p>
          SIRET{FINE}: <span className="donnee">{organisme.siret}</span>
        </p>
      ) : null}
      {organisme.nda ? (
        <p>
          Déclaration d’activité enregistrée sous le numéro <span className="donnee">{organisme.nda}</span> auprès du préfet de région. Cet enregistrement ne
          vaut pas agrément de l’État.
        </p>
      ) : null}
      {organisme.certificatQualiopi ? (
        <p>
          Certification qualité Qualiopi{FINE}: {typographie(organisme.certificatQualiopi)}
        </p>
      ) : null}
    </section>
  );
}
