import { z } from "zod";
import { type Acces, type Adaptateur, appeler, type Brouillon, EchecOutil, enCentimes, type FactureLue, horsTaxes, sansTrace } from "@/lib/facturation/appel";
import type { StatutFacture } from "@/lib/facturation/outils";
import { LIBELLES_MENTION_TVA, TAUX_TVA_NORMAL } from "@/lib/validations/qualiopi";

// Sellsy, API v2 (https://docs.sellsy.com/api/v2) : accès personnel « Client ID:Client Secret », échangé contre un jeton court.

const id = z.number().transform(String);
const jetonSchema = z.object({ access_token: z.string().min(1) });
const abonnementSchema = z.object({ billing_address: z.object({ client_name: z.string().min(1) }) });
const tiersSchema = z.object({
  id,
  invoicing_address_id: z.number().nullish(),
  legal_france: z.object({ siret: z.string().nullish(), siren: z.string().nullish() }).nullish(),
});
const listeSchema = z.object({ data: z.array(tiersSchema) });
const taxesSchema = z.object({
  data: z.array(
    z.object({
      id: z.number(),
      rate: z.number(),
      label: z.string().nullish(),
      system_label: z.string().nullish(),
      is_active: z.boolean().nullish(),
      is_ecotax: z.boolean().nullish(),
      category: z.string().nullish(),
      vatex: z.string().nullish(),
      is_einvoicing_compliant: z.boolean().nullish(),
    }),
  ),
});
type Taxe = z.output<typeof taxesSchema>["data"][number];
const factureSchema = z.object({ id, number: z.string().nullish(), status: z.string(), amounts: z.object({ total_incl_tax: z.string() }) });

// Un jeton par opération : `acces` naît avec elle et disparaît avec elle
const jetons = new WeakMap<Acces, Promise<string>>();
async function demanderJeton(a: Acces) {
  const [client_id, ...secret] = a.cle.split(":");
  try {
    const corps = { grant_type: "client_credentials", client_id, client_secret: secret.join(":") };
    return (await appeler(jetonSchema, a.jeton ?? "", null, { corps })).access_token;
  } catch (erreur) {
    // Identifiants refusés en 400 ou en 401 ; aucune facture n'est partie à ce stade
    if (erreur instanceof EchecOutil && erreur.statut === 400) throw new EchecOutil("cle", erreur.detail, 400);
    throw sansTrace(erreur);
  }
}

async function appel<T extends z.ZodType>(a: Acces, schema: T, chemin: string, options?: Parameters<typeof appeler>[3]) {
  if (!jetons.has(a)) jetons.set(a, demanderJeton(a));
  return appeler(schema, `${a.base}${chemin}`, `Bearer ${await jetons.get(a)!}`, options);
}

const STATUTS: Record<string, StatutFacture> = { draft: "BROUILLON", due: "A_PAYER", payinprogress: "A_PAYER", late: "A_PAYER", paid: "PAYEE" };

function lue(f: z.output<typeof factureSchema>): FactureLue | null {
  if (f.status === "cancelled") return null;
  const statut = STATUTS[f.status];
  if (!statut) throw new EchecOutil("incertain", `statut inconnu ${f.status}`);
  return { externeId: f.id, numero: statut === "BROUILLON" ? null : f.number || null, statut, montantCentimes: enCentimes(f.amounts.total_incl_tax) };
}

const SANS_TVA = {
  exoneration: { code: /261-?4|132-1[ij]/i, libelle: /261|formation/i },
  franchise: { code: /franchise/i, libelle: /293|franchise/i },
} as const;

// Le taux vient des réglages de l'organisme. À 0 %, plusieurs motifs coexistent : celui de la formation ou de la franchise
// d'abord, sinon le seul taux sans motif précis, avec la mention écrite en note.
export function choisirTaxe(taxes: Taxe[], tva: Brouillon["tva"]): { id: number; mention: boolean } | null {
  const utiles = taxes.filter((t) => t.is_active !== false && !t.is_ecotax && t.is_einvoicing_compliant !== false);
  if (tva === "assujetti") {
    const normales = utiles.filter((t) => t.rate === TAUX_TVA_NORMAL * 100);
    const t = normales.find((x) => x.category === "S") ?? normales.find((x) => !x.category);
    return t ? { id: t.id, mention: false } : null;
  }
  const { code, libelle } = SANS_TVA[tva];
  const nulles = utiles.filter((t) => t.rate === 0 && (!t.category || t.category === "E"));
  const precise = nulles.find((t) => t.vatex && code.test(t.vatex)) ?? nulles.find((t) => libelle.test(`${t.label ?? ""} ${t.system_label ?? ""}`));
  if (precise) return { id: precise.id, mention: false };
  const autre = SANS_TVA[tva === "franchise" ? "exoneration" : "franchise"].libelle;
  const vagues = nulles.filter((t) => !t.vatex && !autre.test(`${t.label ?? ""} ${t.system_label ?? ""}`));
  return vagues.length === 1 ? { id: vagues[0]!.id, mention: true } : null;
}

const SANS_TAXE: Record<Brouillon["tva"], string> = {
  assujetti: "aucune TVA à 20 % active dans vos réglages Sellsy.",
  exoneration: "aucune TVA à 0 % pour la formation (article 261) dans vos réglages Sellsy. Ajoutez-la, puis recommencez.",
  franchise: "aucune TVA à 0 % pour la franchise en base (article 293 B) dans vos réglages Sellsy. Ajoutez-la, puis recommencez.",
};

async function retrouverTiers(a: Acces, { client: c }: Brouillon) {
  const chercher = async (type: "companies" | "individuals", filters: Record<string, unknown>) =>
    (await appel(a, listeSchema, `/${type}/search`, { corps: { filters }, parametres: { limit: "100" } })).data;
  const { identite } = c;
  if (identite.genre === "particulier")
    return (
      (await chercher("individuals", { reference: [`lunedy-${identite.userId}`] }))[0] ??
      (c.email ? (await chercher("individuals", { email: c.email }))[0] : undefined)
    );
  const siren = identite.siret.slice(0, 9);
  return (
    (await chercher("companies", { siret: identite.siret }))[0] ??
    // Société saisie sans son SIRET : même nom et même SIREN
    (await chercher("companies", { name: c.nom })).find((x) => !x.legal_france?.siret && x.legal_france?.siren?.replace(/\s/g, "") === siren)
  );
}

export const sellsy: Adaptateur = {
  async verifier(a) {
    await appel(a, taxesSchema, "/taxes", { parametres: { limit: "1" } });
    for (const type of ["companies", "individuals", "invoices"])
      await appel(a, z.object({ data: z.array(z.unknown()) }), `/${type}`, { parametres: { limit: "1" } });
    // Le nom demande une autorisation de plus, dont on se passe
    const nom = await appel(a, abonnementSchema, "/settings/subscription").then(
      (s) => s.billing_address.client_name,
      () => "Compte Sellsy",
    );
    // Sellsy ne donne pas d'identifiant de compte : celui de l'accès en tient lieu
    return { compteId: a.cle.split(":")[0]!, compteNom: nom, comptes: [] };
  },

  async client(a, b) {
    const { client: c } = b;
    const type = c.identite.genre === "entreprise" ? "companies" : "individuals";
    const tiers =
      (await retrouverTiers(a, b)) ??
      (await appel(a, tiersSchema, `/${type}`, {
        corps: {
          type: "client",
          ...(c.email ? { email: c.email } : {}),
          ...(c.identite.genre === "entreprise"
            ? { name: c.nom, legal_france: { siret: c.identite.siret } }
            : { first_name: c.identite.prenom, last_name: c.identite.nomFamille, reference: `lunedy-${c.identite.userId}` }),
        },
      }));
    // L'adresse se crée à part : aussi quand un essai précédent s'est arrêté entre les deux
    if (!tiers.invoicing_address_id)
      await appel(a, z.unknown(), `/${type}/${tiers.id}/addresses`, {
        corps: {
          name: "Facturation",
          address_line_1: c.adresse.rue,
          postal_code: c.adresse.codePostal,
          city: c.adresse.ville,
          country_code: "FR",
          is_invoicing_address: true,
        },
      });
    return `${c.identite.genre === "entreprise" ? "company" : "individual"}:${tiers.id}`;
  },

  async creer(a, b, clientId) {
    const { data } = await appel(a, taxesSchema, "/taxes", { parametres: { limit: "100" } }).catch((e: unknown) => {
      throw sansTrace(e);
    });
    const taxe = choisirTaxe(data, b.tva);
    if (!taxe) throw new EchecOutil("refus", SANS_TAXE[b.tva]);
    const [type, tiers] = clientId.split(":");
    const cree = await appel(a, factureSchema, "/invoices", {
      corps: {
        date: b.date,
        due_date: b.echeance,
        subject: b.objet,
        currency: "EUR",
        related: [{ id: Number(tiers), type }],
        // Refusé quand la formation tient en un jour ; la période est aussi dans chaque ligne
        ...(b.fin > b.debut ? { service_dates: { start: b.debut, end: b.fin } } : {}),
        ...(taxe.mention && b.tva !== "assujetti" ? { note: LIBELLES_MENTION_TVA[b.tva] } : {}),
        rows: b.lignes.map((l) => ({
          type: "single",
          quantity: "1",
          unit_amount: horsTaxes(l.montantCentimes, b.tva, TAUX_TVA_NORMAL, 2),
          tax_id: taxe.id,
          description: `${l.titre}\n${l.detail}`,
        })),
      },
    });
    const l = lue(cree);
    if (!l) throw new EchecOutil("incertain", "facture rendue annulée");
    return l;
  },

  async lire(a, externeId) {
    try {
      return lue(await appel(a, factureSchema, `/invoices/${encodeURIComponent(externeId)}`));
    } catch (erreur) {
      if (erreur instanceof EchecOutil && erreur.nature === "introuvable") return null;
      throw erreur;
    }
  },

  retrouver: async () => undefined,
};
