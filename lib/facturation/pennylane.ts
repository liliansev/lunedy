import { z } from "zod";
import { type Acces, type Adaptateur, appeler, type Brouillon, EchecOutil, enCentimes, type FactureLue, horsTaxes } from "@/lib/facturation/appel";
import type { StatutFacture } from "@/lib/facturation/outils";
import { LIBELLES_MENTION_TVA, TAUX_TVA_NORMAL } from "@/lib/validations/qualiopi";

// Pennylane, API v2 (https://pennylane.readme.io) : jeton d'entreprise en Bearer.

const id = z.union([z.number(), z.string()]).transform(String);
const compteSchema = z.object({ company: z.object({ id, name: z.string() }) });
const listeSchema = z.object({ items: z.array(z.object({ id })) });
const clientSchema = z.object({ id });
const factureSchema = z.object({
  id,
  invoice_number: z.string().nullish(),
  currency_amount: z.string(),
  status: z.string(),
  draft: z.boolean(),
  paid: z.boolean(),
});
const facturesSchema = z.object({ items: z.array(factureSchema) });

const appel = <T extends z.ZodType>(a: Acces, schema: T, chemin: string, options?: Parameters<typeof appeler>[3]) =>
  appeler(schema, `${a.base}${chemin}`, `Bearer ${a.cle}`, options);
const filtre = (field: string, value: string) => ({ filter: JSON.stringify([{ field, operator: "eq", value }]) });

function lue(f: z.output<typeof factureSchema>): FactureLue | null {
  if (f.status === "cancelled") return null;
  const statut: StatutFacture = f.draft ? "BROUILLON" : f.paid ? "PAYEE" : "A_PAYER";
  return { externeId: f.id, numero: f.draft ? null : f.invoice_number || null, statut, montantCentimes: enCentimes(f.currency_amount) };
}

async function chercher(a: Acces, field: string, value: string) {
  return (await appel(a, listeSchema, "/customers", { parametres: filtre(field, value) })).items[0]?.id ?? null;
}

async function client(a: Acces, { client: c }: Brouillon) {
  const externe = c.identite.genre === "entreprise" ? `lunedy-siret-${c.identite.siret}` : `lunedy-eleve-${c.identite.userId}`;
  const retrouver = async () => {
    const connu = await chercher(a, "external_reference", externe);
    if (connu || c.identite.genre !== "entreprise") return connu;
    // Client déjà saisi par l'organisme : par SIRET, puis par SIREN
    return (await chercher(a, "reg_no", c.identite.siret)) ?? (await chercher(a, "reg_no", c.identite.siret.slice(0, 9)));
  };
  const connu = await retrouver();
  if (connu) return connu;
  const commun = {
    external_reference: externe,
    emails: c.email ? [c.email] : [],
    billing_address: { address: c.adresse.rue, postal_code: c.adresse.codePostal, city: c.adresse.ville, country_alpha2: "FR" },
  };
  try {
    return c.identite.genre === "entreprise"
      ? (await appel(a, clientSchema, "/company_customers", { corps: { ...commun, name: c.nom, reg_no: c.identite.siret } })).id
      : (await appel(a, clientSchema, "/individual_customers", { corps: { ...commun, first_name: c.identite.prenom, last_name: c.identite.nomFamille } })).id;
  } catch (erreur) {
    // Créé entre-temps par un autre envoi
    const cree = erreur instanceof EchecOutil && erreur.statut === 409 ? await retrouver() : null;
    if (cree) return cree;
    throw erreur;
  }
}

export const pennylane: Adaptateur = {
  async verifier(a) {
    const { company } = await appel(a, compteSchema, "/me");
    // Le jeton peut être valide sans les droits utiles : une lecture de chaque liste le dit tout de suite
    await appel(a, listeSchema, "/customers", { parametres: { limit: "1" } });
    await appel(a, listeSchema, "/customer_invoices", { parametres: { limit: "1" } });
    return { compteId: company.id, compteNom: company.name, comptes: [] };
  },
  client,
  async creer(a, b, clientId) {
    const assujetti = b.tva === "assujetti";
    const facture = await appel(a, factureSchema, "/customer_invoices", {
      corps: {
        draft: true,
        date: b.date,
        deadline: b.echeance,
        customer_id: Number(clientId),
        external_reference: b.reference,
        pdf_invoice_subject: b.objet,
        ...(assujetti ? {} : { special_mention: LIBELLES_MENTION_TVA[b.tva] }),
        invoice_lines: b.lignes.map((l) => ({
          label: l.titre,
          description: l.detail,
          quantity: 1,
          unit: "forfait",
          raw_currency_unit_price: horsTaxes(l.montantCentimes, b.tva, TAUX_TVA_NORMAL, 6),
          vat_rate: assujetti ? "FR_200" : "exempt",
        })),
      },
    });
    const l = lue(facture);
    if (!l) throw new EchecOutil("incertain", "facture rendue annulée");
    return l;
  },
  async lire(a, externeId) {
    try {
      return lue(await appel(a, factureSchema, `/customer_invoices/${encodeURIComponent(externeId)}`));
    } catch (erreur) {
      if (erreur instanceof EchecOutil && erreur.nature === "introuvable") return null;
      throw erreur;
    }
  },
  async retrouver(a, reference) {
    const f = (await appel(a, facturesSchema, "/customer_invoices", { parametres: filtre("external_reference", reference) })).items[0];
    return f ? lue(f) : null;
  },
};
