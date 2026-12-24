import { z } from "zod";
import { type Acces, type Adaptateur, appeler, type Brouillon, EchecOutil, type FactureLue, horsTaxes, sansTrace } from "@/lib/facturation/appel";
import type { StatutFacture } from "@/lib/facturation/outils";
import { TAUX_TVA_NORMAL } from "@/lib/validations/qualiopi";

// Abby (https://docs.abby.fr) : clé d'API en Bearer. Une facture naît vide, puis se remplit en plusieurs appels.

const id = z.object({ id: z.string() });
const compteSchema = z.object({
  company: z.object({ id: z.string(), commercialName: z.string().nullish(), siret: z.string().nullish(), isInTestMode: z.boolean().nullish() }),
});
const organisationsSchema = z.object({ docs: z.array(z.object({ id: z.string(), siret: z.string().nullish() })) });
const contactsSchema = z.object({ docs: z.array(z.object({ id: z.string(), emails: z.array(z.string()).nullish() })) });
const factureSchema = z.object({
  id: z.string(),
  number: z.string().nullish(),
  state: z.string(),
  canceledAt: z.number().nullish(),
  total: z.object({ amountWithTaxAfterDiscount: z.number() }),
});

const appel = <T extends z.ZodType>(a: Acces, schema: T, chemin: string, options?: Parameters<typeof appeler>[3]) =>
  appeler(schema, `${a.base}${chemin}`, `Bearer ${a.cle}`, options);
const page = (search?: string) => ({ parametres: { page: "1", limit: "100", ...(search ? { search } : {}) } });

const STATUTS: Record<string, StatutFacture> = { draft: "BROUILLON", finalized: "A_PAYER", signed: "A_PAYER", paid: "PAYEE" };
const MENTIONS = { exoneration: "cibs_education_continuing_training", franchise: "cibs_franchise_in_base" } as const;

// Dates en secondes ; midi en temps universel tombe le même jour à Paris
const enSecondes = (jour: string) => Date.parse(`${jour}T12:00:00Z`) / 1000;

function lue(f: z.output<typeof factureSchema>): FactureLue | null {
  // Une facture annulée garde son état et reçoit une date d'annulation
  if (f.canceledAt || f.state === "refused") return null;
  const statut = STATUTS[f.state];
  if (!statut) throw new EchecOutil("incertain", `statut inconnu ${f.state}`);
  return {
    externeId: f.id,
    numero: statut === "BROUILLON" ? null : f.number || null,
    statut,
    montantCentimes: Math.round(f.total.amountWithTaxAfterDiscount),
  };
}

async function remplir(a: Acces, b: Brouillon, facture: string) {
  const patch = <T extends z.ZodType>(schema: T, chemin: string, corps: unknown) => appel(a, schema, chemin, { methode: "PATCH", corps });
  if (b.tva !== "assujetti") await patch(z.unknown(), `/v2/billing/invoice/${facture}/general-informations`, { vatMention: MENTIONS[b.tva] });
  await patch(z.unknown(), `/v2/billing/invoice/${facture}/timeline`, {
    emittedAt: enSecondes(b.date),
    paymentDelay: "other",
    customDueDate: enSecondes(b.echeance),
    deliveryDate: enSecondes(b.fin),
  });
  await patch(z.unknown(), `/v2/billing/${facture}/title`, { title: b.objet });
  return patch(factureSchema, `/v2/billing/${facture}/lines`, {
    lines: b.lignes.map((l) => ({
      designation: l.titre,
      description: l.detail,
      quantity: 1,
      quantityUnit: "fixed_rate",
      type: "service_delivery",
      unitPrice: Math.round(Number(horsTaxes(l.montantCentimes, b.tva, TAUX_TVA_NORMAL, 2)) * 100),
      vatCode: b.tva === "assujetti" ? "FR_2000" : "FR_00HT",
    })),
  });
}

export const abby: Adaptateur = {
  async verifier(a) {
    const { company } = await appel(a, compteSchema, "/v2/company/me");
    await appel(a, organisationsSchema, "/organizations", page());
    const nom = company.commercialName || (company.siret ? `SIRET ${company.siret}` : "Abby");
    return { compteId: company.id, compteNom: company.isInTestMode ? `${nom} (mode test)` : nom, comptes: [] };
  },

  async client(a, { client: c }) {
    const { identite } = c;
    // La recherche ne porte que sur les noms : le SIRET, le SIREN ou l'adresse e-mail tranche ensuite
    const connu =
      identite.genre === "entreprise"
        ? (await appel(a, organisationsSchema, "/organizations", page(c.nom))).docs.find((o) => {
            const siret = o.siret?.replace(/\s/g, "");
            return siret === identite.siret || siret === identite.siret.slice(0, 9);
          })
        : c.email
          ? (await appel(a, contactsSchema, "/contacts", page(identite.nomFamille))).docs.find((x) =>
              x.emails?.some((e) => e.toLowerCase() === c.email!.toLowerCase()),
            )
          : undefined;
    if (connu) return connu.id;
    const commun = {
      emails: c.email ? [c.email] : [],
      billingAddress: { address: c.adresse.rue, zipCode: c.adresse.codePostal, city: c.adresse.ville, country: "FR" },
    };
    return identite.genre === "entreprise"
      ? (await appel(a, id, "/organization", { corps: { ...commun, name: c.nom, siret: identite.siret } })).id
      : (await appel(a, id, "/contact", { corps: { ...commun, firstname: identite.prenom, lastname: identite.nomFamille } })).id;
  },

  async creer(a, b, clientId) {
    const facture = encodeURIComponent((await appel(a, id, `/v2/billing/invoice/${encodeURIComponent(clientId)}`, { methode: "POST" })).id);
    try {
      const l = lue(await remplir(a, b, facture));
      if (!l) throw new EchecOutil("incertain", "facture rendue annulée");
      return l;
    } catch (erreur) {
      // Un brouillon à moitié rempli ne reste pas chez l'organisme ; s'il ne part pas, la création devient « à vérifier »
      await appel(a, z.unknown(), `/v2/billing/${facture}`, { methode: "DELETE" }).catch((e: unknown) => {
        if (!(e instanceof EchecOutil && e.nature === "introuvable")) throw new EchecOutil("incertain", "brouillon incomplet resté chez l’outil");
      });
      throw sansTrace(erreur);
    }
  },

  async lire(a, externeId) {
    try {
      return lue(await appel(a, factureSchema, `/v2/billing/invoice/${encodeURIComponent(externeId)}`));
    } catch (erreur) {
      if (erreur instanceof EchecOutil && erreur.nature === "introuvable") return null;
      throw erreur;
    }
  },

  retrouver: async () => undefined,
};
