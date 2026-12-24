import { z } from "zod";
import { type Acces, type Adaptateur, appeler, EchecOutil, type FactureLue, horsTaxes } from "@/lib/facturation/appel";
import type { StatutFacture } from "@/lib/facturation/outils";
import { TAUX_TVA_NORMAL } from "@/lib/validations/qualiopi";

// Qonto, Business API (https://docs.qonto.com) : « identifiant:clé secrète » tel quel dans Authorization.

const organisationSchema = z.object({
  organization: z.object({
    id: z.string(),
    name: z.string().nullish(),
    legal_name: z.string().nullish(),
    bank_accounts: z.array(
      z.object({
        iban: z.string().nullish(),
        name: z.string().nullish(),
        main: z.boolean().nullish(),
        status: z.string().nullish(),
        currency: z.string().nullish(),
        is_external_account: z.boolean().nullish(),
      }),
    ),
  }),
});
const clientsSchema = z.object({ clients: z.array(z.object({ id: z.string() })) });
const clientSchema = z.object({ client: z.object({ id: z.string() }) });
const factureSchema = z.object({
  client_invoice: z.object({
    id: z.string(),
    number: z.string().nullish(),
    status: z.string(),
    total_amount_cents: z.number(),
  }),
});

const appel = <T extends z.ZodType>(a: Acces, schema: T, chemin: string, options?: Parameters<typeof appeler>[3]) =>
  appeler(schema, `${a.base}${chemin}`, a.cle, { ...options, entetes: a.entetes });

const STATUTS: Record<string, StatutFacture> = { draft: "BROUILLON", unpaid: "A_PAYER", paid: "PAYEE" };
const MOTIFS_SANS_TVA = { exoneration: "S261", franchise: "S293B" } as const;

function lue({ client_invoice: f }: z.output<typeof factureSchema>): FactureLue | null {
  if (f.status === "canceled") return null;
  const statut = STATUTS[f.status];
  if (!statut) throw new EchecOutil("incertain", `statut inconnu ${f.status}`);
  return { externeId: f.id, numero: statut === "BROUILLON" ? null : f.number || null, statut, montantCentimes: f.total_amount_cents };
}

async function chercher(a: Acces, champ: "tax_identification_number" | "email", valeur: string) {
  return (await appel(a, clientsSchema, "/v2/clients", { parametres: { [`filter[${champ}]`]: valeur } })).clients[0]?.id ?? null;
}

const couper = (texte: string, max: number) => (texte.length > max ? `${texte.slice(0, max - 1).trimEnd()}…` : texte);

export const qonto: Adaptateur = {
  async verifier(a) {
    const { organization: o } = await appel(a, organisationSchema, "/v2/organization");
    await appel(a, clientsSchema, "/v2/clients", { parametres: { per_page: "1" } });
    const comptes = o.bank_accounts
      .filter((c) => c.iban && c.status !== "closed" && !c.is_external_account && (c.currency ?? "EUR") === "EUR")
      .sort((x, y) => Number(y.main ?? false) - Number(x.main ?? false))
      .map((c) => ({ iban: c.iban!, nom: c.name || "Compte principal" }));
    if (!comptes.length) throw new EchecOutil("refus", "aucun compte en euros ouvert");
    return { compteId: o.id, compteNom: `${o.legal_name || o.name || "Qonto"}${a.entetes ? " (bac à sable)" : ""}`, comptes };
  },

  async client(a, { client: c }) {
    const { identite } = c;
    const connu =
      identite.genre === "entreprise"
        ? ((await chercher(a, "tax_identification_number", identite.siret)) ?? (await chercher(a, "tax_identification_number", identite.siret.slice(0, 9))))
        : c.email
          ? await chercher(a, "email", c.email)
          : null;
    if (connu) return connu;
    const { client } = await appel(a, clientSchema, "/v2/clients", {
      corps: {
        ...(identite.genre === "entreprise"
          ? { kind: "company", name: c.nom, tax_identification_number: identite.siret }
          : { kind: "individual", first_name: identite.prenom, last_name: identite.nomFamille }),
        ...(c.email ? { email: c.email } : {}),
        currency: "EUR",
        locale: "FR",
        billing_address: { street_address: c.adresse.rue, zip_code: c.adresse.codePostal, city: c.adresse.ville, country_code: "FR" },
      },
    });
    return client.id;
  },

  async creer(a, b, clientId) {
    const cree = await appel(a, factureSchema, "/v2/client_invoices", {
      corps: {
        client_id: clientId,
        status: "draft",
        issue_date: b.date,
        due_date: b.echeance,
        performance_start_date: b.debut,
        performance_end_date: b.fin,
        currency: "EUR",
        payment_methods: { iban: b.iban },
        items: b.lignes.map((l) => ({
          title: couper(l.titre, 40),
          // Titre coupé : il revient entier dans le détail
          description: couper(l.titre.length > 40 ? `${l.titre}\n${l.detail}` : l.detail, 300),
          quantity: "1",
          unit_price: { value: horsTaxes(l.montantCentimes, b.tva, TAUX_TVA_NORMAL, 2), currency: "EUR" },
          ...(b.tva === "assujetti" ? { vat_rate: String(TAUX_TVA_NORMAL) } : { vat_rate: "0", vat_exemption_reason: MOTIFS_SANS_TVA[b.tva] }),
        })),
      },
    });
    const l = lue(cree);
    if (!l) throw new EchecOutil("incertain", "facture rendue annulée");
    return l;
  },

  async lire(a, externeId) {
    try {
      return lue(await appel(a, factureSchema, `/v2/client_invoices/${encodeURIComponent(externeId)}`));
    } catch (erreur) {
      if (erreur instanceof EchecOutil && erreur.nature === "introuvable") return null;
      throw erreur;
    }
  },

  retrouver: async () => undefined,
};
