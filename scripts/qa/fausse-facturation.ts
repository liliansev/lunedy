// Fausses API de Pennylane, Qonto, Abby et Sellsy (/pennylane, /qonto…), en mémoire : les seuls points d'accès que Lunedy
// appelle, avec les champs obligatoires de leur documentation. Aucune donnée réelle, aucun appel extérieur. Sert à scripts/qa/facturation.ts
// et aux essais à la main : `pnpm exec tsx scripts/qa/fausse-facturation.ts [port]`, puis FACTURATION_API_ESSAI=http://127.0.0.1:3212
// dans .env.local. Clés acceptées : « essai » (Pennylane, Abby) ou « essai » et « secret » (Qonto, Sellsy) ; « lecture » et
// « lecture:seule » n'ont pas les droits. Sellsy : « autre » et « secret » ouvrent le même compte par un autre accès.
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { pathToFileURL } from "node:url";

type Objet = Record<string, unknown>;
export type FausseApi = {
  adresse: string;
  clients: Objet[];
  factures: Objet[];
  appels: string[];
  // Prochaine création de facture : « perdue » la crée puis coupe la connexion, « refus » la refuse. Abby, qui la remplit en
  // plusieurs appels : « etape » en rate un, « bloquee » aussi et ne laisse pas retirer le brouillon.
  prochaine: "perdue" | "refus" | "etape" | "bloquee" | null;
  fermer: () => Promise<void>;
};

type Rendu = [number, unknown] | "couper";
const texte = (v: unknown) => typeof v === "string" && v.trim() !== "";
const manquants = (o: Objet, champs: string[]) => champs.filter((c) => o[c] === undefined || o[c] === null || o[c] === "");

async function lireCorps(requete: IncomingMessage): Promise<Objet> {
  let t = "";
  for await (const morceau of requete) t += String(morceau);
  return t ? (JSON.parse(t) as Objet) : {};
}

export async function lancerFausseApi(port = 0): Promise<FausseApi> {
  const api: FausseApi = { adresse: "", clients: [], factures: [], appels: [], prochaine: null, fermer: async () => {} };
  let suite = 100;

  const pennylane = (methode: string, chemin: string, url: URL, corps: Objet): Rendu => {
    const filtres = JSON.parse(url.searchParams.get("filter") ?? "[]") as { field: string; operator: string; value: string }[];
    const filtrer = (liste: Objet[]) => ({ items: liste.filter((x) => filtres.every((f) => x[f.field] === f.value)), has_more: false, next_cursor: null });
    if (methode === "GET" && chemin === "/me") return [200, { user: { id: 1 }, company: { id: 42, name: "Organisme d’essai", reg_no: "000000000" } }];
    if (methode === "GET" && chemin === "/customers") return [200, filtrer(api.clients)];
    if (methode === "GET" && chemin === "/customer_invoices") return [200, filtrer(api.factures)];
    if (methode === "POST" && (chemin === "/company_customers" || chemin === "/individual_customers")) {
      const manque = manquants(corps, chemin === "/company_customers" ? ["name", "billing_address"] : ["first_name", "last_name", "billing_address"]);
      manque.push(...manquants((corps.billing_address ?? {}) as Objet, ["address", "postal_code", "city", "country_alpha2"]));
      if (manque.length) return [422, { error: `Missing ${manque.join(", ")}`, status: 422 }];
      if (api.clients.some((c) => c.external_reference === corps.external_reference)) return [409, { error: "external_reference taken", status: 409 }];
      const client = { ...corps, id: suite++ };
      api.clients.push(client);
      return [201, client];
    }
    if (methode === "POST" && chemin === "/customer_invoices") {
      if (api.prochaine === "refus") return [422, { error: "Invalid deadline", status: 422 }];
      const manque = manquants(corps, ["date", "deadline", "customer_id", "draft", "invoice_lines"]);
      const lignes = (corps.invoice_lines ?? []) as Objet[];
      for (const l of lignes) manque.push(...manquants(l, ["label", "quantity", "unit", "raw_currency_unit_price", "vat_rate"]));
      if (typeof corps.customer_id !== "number") manque.push("customer_id integer");
      if (lignes.some((l) => !/^\d+(\.\d{1,6})?$/.test(String(l.raw_currency_unit_price)))) manque.push("price format");
      if (lignes.some((l) => !["FR_200", "exempt"].includes(String(l.vat_rate)))) manque.push("vat_rate");
      if (!api.clients.some((c) => c.id === corps.customer_id)) return [404, { error: "Customer not found", status: 404 }];
      if (manque.length) return [422, { error: `Missing ${manque.join(", ")}`, status: 422 }];
      const total = lignes.reduce((n, l) => n + Number(l.raw_currency_unit_price) * Number(l.quantity) * (l.vat_rate === "FR_200" ? 1.2 : 1), 0).toFixed(2);
      const facture = { ...corps, id: suite++, invoice_number: "", amount: total, currency_amount: total, paid: false, status: "draft" };
      api.factures.push(facture);
      return api.prochaine === "perdue" ? "couper" : [201, facture];
    }
    const id = /^\/customer_invoices\/(\d+)$/.exec(chemin)?.[1];
    const facture = id && api.factures.find((f) => f.id === Number(id));
    return facture ? [200, facture] : [404, { error: "Not found", status: 404 }];
  };

  const qonto = (methode: string, chemin: string, url: URL, corps: Objet): Rendu => {
    const erreur = (statut: number, detail: string): [number, unknown] => [statut, { errors: [{ status: String(statut), code: "invalid", detail }] }];
    if (methode === "GET" && chemin === "/v2/organization") {
      const compte = { status: "active", currency: "EUR", is_external_account: false };
      const comptes = [
        { ...compte, iban: "FR7600000000000000000000002", name: "Réserve", main: false },
        { ...compte, iban: "FR7600000000000000000000001", name: "Compte principal", main: true },
        { ...compte, iban: "FR7600000000000000000000003", name: "Ancien compte", main: false, status: "closed" },
      ];
      return [200, { organization: { id: "org-essai", name: "Organisme d’essai", legal_name: "Organisme d’essai SAS", bank_accounts: comptes } }];
    }
    if (chemin === "/v2/clients" && methode === "GET") {
      const criteres = [...url.searchParams].flatMap(([k, v]) => (k.startsWith("filter[") ? [[k.slice(7, -1), v]] : []));
      return [200, { clients: api.clients.filter((c) => criteres.every(([k, v]) => c[k!] === v)) }];
    }
    if (chemin === "/v2/clients" && methode === "POST") {
      const manque = manquants(corps, [
        "kind",
        "currency",
        "locale",
        "billing_address",
        ...(corps.kind === "company" ? ["name", "tax_identification_number"] : ["first_name", "last_name"]),
      ]);
      manque.push(...manquants((corps.billing_address ?? {}) as Objet, ["street_address", "zip_code", "city", "country_code"]));
      if (manque.length) return erreur(422, `Missing ${manque.join(", ")}`);
      const client = { ...corps, id: `client-${suite++}` };
      api.clients.push(client);
      return [200, { client }];
    }
    if (chemin === "/v2/client_invoices" && methode === "POST") {
      if (api.prochaine === "refus") return erreur(422, "Automatic numbering is disabled");
      const manque = manquants(corps, ["client_id", "issue_date", "due_date", "currency", "payment_methods", "items"]);
      const lignes = (corps.items ?? []) as (Objet & { unit_price: { value: string; currency: string } })[];
      for (const l of lignes) {
        manque.push(...manquants(l, ["title", "quantity", "unit_price", "vat_rate"]));
        if (String(l.title).length > 40 || String(l.description ?? "").length > 300) manque.push("length");
        if (typeof l.quantity !== "string" || !/^\d+\.\d{2}$/.test(l.unit_price.value)) manque.push("number format");
        if (Number(l.vat_rate) === 0 && !["S261", "S293B"].includes(String(l.vat_exemption_reason))) manque.push("vat_exemption_reason");
      }
      if (!texte((corps.payment_methods as Objet | undefined)?.iban)) manque.push("iban");
      if (manque.length) return erreur(422, `Missing ${manque.join(", ")}`);
      const total = lignes.reduce((n, l) => n + Math.round(Number(l.unit_price.value) * Number(l.quantity) * (1 + Number(l.vat_rate)) * 100), 0);
      const facture = { ...corps, id: `facture-${suite++}`, number: null, total_amount_cents: total };
      api.factures.push(facture);
      return api.prochaine === "perdue" ? "couper" : [201, { client_invoice: facture }];
    }
    const facture = api.factures.find((f) => chemin === `/v2/client_invoices/${String(f.id)}`);
    return facture ? [200, { client_invoice: facture }] : erreur(404, "Not found");
  };

  const abby = (methode: string, chemin: string, url: URL, corps: Objet): Rendu => {
    const erreur = (statut: number, message: string): Rendu => [statut, { statusCode: statut, message, errors: [{ constraints: { regle: message } }] }];
    const inconnus = (o: Objet, permis: string[]) => Object.keys(o).filter((k) => !permis.includes(k));
    if (methode === "GET" && chemin === "/v2/company/me")
      return [200, { company: { id: "abby-essai", commercialName: "Organisme d’essai", siret: "00000000000000", isInTestMode: true } }];
    const organisation = chemin === "/organization";
    if (methode === "GET" && (chemin === "/organizations" || chemin === "/contacts")) {
      if (!url.searchParams.get("page") || !url.searchParams.get("limit")) return erreur(400, "page must be an integer number");
      const cherche = (url.searchParams.get("search") ?? "").toLowerCase();
      const docs = api.clients.filter(
        (c) =>
          (chemin === "/contacts") === Boolean(c.lastname) && `${String(c.name ?? c.firstname)} ${String(c.lastname ?? "")}`.toLowerCase().includes(cherche),
      );
      return [200, { docs, totalDocs: docs.length, page: 1, hasNextPage: false }];
    }
    if (methode === "POST" && (organisation || chemin === "/contact")) {
      const manque = manquants(corps, organisation ? ["name", "siret"] : ["firstname", "lastname"]);
      manque.push(...manquants((corps.billingAddress ?? {}) as Objet, ["address", "zipCode", "city", "country"]));
      manque.push(...inconnus(corps, ["emails", "billingAddress", ...(organisation ? ["name", "siret"] : ["firstname", "lastname"])]));
      if (manque.length) return erreur(400, `Champs : ${manque.join(", ")}`);
      const client = { ...corps, id: `client-${suite++}` };
      api.clients.push(client);
      return [201, client];
    }
    const cree = methode === "POST" && /^\/v2\/billing\/invoice\/([\w-]+)$/.exec(chemin)?.[1];
    if (cree) {
      const issue = api.prochaine;
      if (issue === "refus" || issue === "perdue") api.prochaine = null;
      if (issue === "refus") return [402, { statusCode: 402, message: "Votre offre ne comprend pas l’API." }];
      if (!api.clients.some((c) => c.id === cree)) return erreur(400, "Customer not found");
      const facture = { id: `facture-${suite++}`, customerId: cree, state: "draft", lines: [], total: { amountWithTaxAfterDiscount: 0 } };
      api.factures.push(facture);
      return issue === "perdue" ? "couper" : [201, facture];
    }
    const [, id, partie] = /^\/v2\/billing\/(?:invoice\/)?([\w-]+)(?:\/([\w-]+))?$/.exec(chemin) ?? [];
    const facture = api.factures.find((f) => f.id === id);
    if (!facture) return erreur(404, "Not found");
    if (methode === "GET" && !partie) return [200, facture];
    if (methode === "DELETE" && !partie) {
      const bloquee = api.prochaine === "bloquee";
      api.prochaine = null;
      if (bloquee) return erreur(500, "Panne");
      api.factures.splice(api.factures.indexOf(facture), 1);
      return [204, null];
    }
    if (methode !== "PATCH" || facture.state !== "draft") return erreur(404, "Not found");
    if (partie === "title" && texte(corps.title)) return [200, Object.assign(facture, corps)];
    if (partie === "general-informations" && String(corps.vatMention).startsWith("cibs_")) return [200, Object.assign(facture, corps)];
    if (partie === "timeline") {
      const dates = [corps.emittedAt, corps.customDueDate, corps.deliveryDate];
      return corps.paymentDelay === "other" && dates.every((d) => Number.isInteger(d) && Number(d) < 4102444800)
        ? [200, Object.assign(facture, corps)]
        : erreur(400, "timeline");
    }
    if (partie === "lines") {
      if (api.prochaine === "etape" || api.prochaine === "bloquee") return erreur(500, "Panne");
      const lignes = (corps.lines ?? []) as Objet[];
      const juste = (l: Objet) =>
        !manquants(l, ["designation", "unitPrice", "quantity", "quantityUnit", "type", "vatCode"]).length &&
        Number.isInteger(l.unitPrice) &&
        ["FR_2000", "FR_00HT"].includes(String(l.vatCode));
      if (!lignes.length || !lignes.every(juste)) return erreur(400, "lines");
      const total = lignes.reduce((n, l) => n + Math.round(Number(l.unitPrice) * Number(l.quantity) * (l.vatCode === "FR_2000" ? 1.2 : 1)), 0);
      return [200, Object.assign(facture, corps, { total: { amountWithTaxAfterDiscount: total } })];
    }
    return erreur(400, "Demande inconnue");
  };

  const sellsy = (methode: string, chemin: string, _: URL, corps: Objet): Rendu => {
    const erreur = (code: number, message: string, details: unknown = []): Rendu => [code, { error: { code, message, context: null, details } }];
    if (methode === "GET" && chemin === "/taxes") {
      const taxe = { is_active: true, is_ecotax: false, is_einvoicing_compliant: true, vatex: null };
      const data = [
        { ...taxe, id: 1, rate: 20, label: "Écotaxe", category: "S", is_ecotax: true },
        { ...taxe, id: 2, rate: 20, label: "TVA", category: "S" },
        { ...taxe, id: 3, rate: 0, label: "Autoliquidation", category: "AE", vatex: "VATEX-EU-AE" },
        { ...taxe, id: 4, rate: 0, label: "Franchise en base, 293 B", category: "E", vatex: "VATEX-FR-FRANCHISE" },
        { ...taxe, id: 5, rate: 0, label: "Formation, 261-4-4° a", category: "E", vatex: "VATEX-FR-CGI261-4" },
      ];
      return [200, { data }];
    }
    if (methode === "GET" && chemin === "/settings/subscription") return [200, { billing_address: { client_name: "Organisme d’essai" } }];
    if (methode === "GET" && ["/companies", "/individuals", "/invoices"].includes(chemin)) return [200, { data: [] }];
    const [, genre, tiers, reste] = /^\/(companies|individuals)(?:\/(\d+))?(?:\/(search|addresses))?$/.exec(chemin) ?? [];
    if (methode === "POST" && genre && reste === "search") {
      const f = (corps.filters ?? {}) as Objet;
      if (!Object.keys(f).length) return erreur(400, "filters");
      const data = api.clients.filter(
        (c) =>
          (genre === "individuals") === Boolean(c.last_name) &&
          (!f.siret || (c.legal_france as Objet | undefined)?.siret === f.siret) &&
          (!f.name || String(c.name).toLowerCase() === String(f.name).toLowerCase()) &&
          (!f.email || c.email === f.email) &&
          (!f.reference || (f.reference as unknown[]).includes(c.reference)),
      );
      return [200, { data }];
    }
    if (methode === "POST" && genre && reste === "addresses") {
      const manque = manquants(corps, ["name", "address_line_1", "postal_code", "city", "country_code"]);
      const client = api.clients.find((c) => c.id === Number(tiers));
      if (!client || manque.length) return erreur(client ? 400 : 404, `Missing ${manque.join(", ")}`);
      return [201, Object.assign(client, { invoicing_address_id: suite++, adresse: corps })];
    }
    if (methode === "POST" && genre && !tiers) {
      const manque = manquants(corps, genre === "companies" ? ["type", "name"] : ["type", "last_name"]);
      if (manque.length) return erreur(400, `Missing ${manque.join(", ")}`);
      const client = { ...corps, id: suite++, invoicing_address_id: null };
      api.clients.push(client);
      return [201, client];
    }
    if (methode === "POST" && chemin === "/invoices") {
      if (api.prochaine === "refus") return erreur(400, "Demande invalide.", { due_date: ["Échéance passée."] });
      const manque = manquants(corps, ["date", "due_date", "currency", "related", "rows"]);
      const lignes = (corps.rows ?? []) as Objet[];
      for (const l of lignes) manque.push(...manquants(l, ["type", "unit_amount", "quantity", "tax_id", "description"]));
      if (lignes.some((l) => typeof l.unit_amount !== "string" || typeof l.quantity !== "string" || typeof l.tax_id !== "number")) manque.push("types");
      const lie = (corps.related as Objet[] | undefined)?.[0];
      if (!api.clients.some((c) => c.id === lie?.id && (c.last_name ? "individual" : "company") === lie?.type)) manque.push("related");
      const dates = corps.service_dates as { start: string; end: string } | undefined;
      if (dates && dates.end <= dates.start) manque.push("service_dates");
      if (manque.length) return erreur(400, `Missing ${manque.join(", ")}`);
      const total = lignes.reduce((n, l) => n + Math.round(Number(l.unit_amount) * Number(l.quantity) * (l.tax_id === 2 ? 1.2 : 1) * 100) / 100, 0);
      const facture = { ...corps, id: suite++, number: null, status: "draft", amounts: { total_incl_tax: total.toFixed(2) } };
      api.factures.push(facture);
      return api.prochaine === "perdue" ? "couper" : [201, facture];
    }
    const facture = api.factures.find((f) => methode === "GET" && chemin === `/invoices/${String(f.id)}`);
    return facture ? [200, facture] : erreur(404, "Not found");
  };

  // `compte` : le seul chemin qu'une clé sans droits peut lire
  const OUTILS: Record<string, { gerer: typeof qonto; cle: string; lecture: string; compte?: string }> = {
    pennylane: { gerer: pennylane, cle: "Bearer essai", lecture: "Bearer lecture", compte: "/me" },
    qonto: { gerer: qonto, cle: "essai:secret", lecture: "lecture:seule" },
    abby: { gerer: abby, cle: "Bearer essai", lecture: "Bearer lecture", compte: "/v2/company/me" },
    sellsy: { gerer: sellsy, cle: "Bearer jeton-essai", lecture: "Bearer jeton-lecture", compte: "/taxes" },
  };
  const jeton = (corps: Objet): Rendu => {
    const connus: Record<string, string> = { "essai:secret": "jeton-essai", "autre:secret": "jeton-essai", "lecture:seule": "jeton-lecture" };
    const connu = connus[`${String(corps.client_id)}:${String(corps.client_secret)}`];
    if (corps.grant_type !== "client_credentials" || !connu) return [401, { error: "invalid_client", error_description: "Client authentication failed" }];
    return [200, { token_type: "Bearer", expires_in: 86400, access_token: connu }];
  };

  const serveur = createServer((requete, reponse) => {
    void (async () => {
      const url = new URL(requete.url ?? "/", "http://127.0.0.1");
      const [, nom = "", chemin = "/"] = /^\/(\w+)(\/.*)$/.exec(url.pathname) ?? [];
      const outil = OUTILS[nom];
      const methode = requete.method ?? "GET";
      const corps = await lireCorps(requete);
      api.appels.push(`${methode} ${url.pathname}`);
      const cle = requete.headers.authorization;
      const rendu: Rendu = !outil
        ? [404, { error: "Not found" }]
        : nom === "sellsy" && chemin === "/jeton"
          ? jeton(corps)
          : cle === outil.lecture && chemin !== outil.compte
            ? [403, { error: "Missing scope", status: 403 }]
            : cle !== outil.cle && cle !== outil.lecture
              ? [401, { error: "Unauthorized", status: 401 }]
              : outil.gerer(methode, chemin, url, corps);
      if (methode === "POST" && chemin.endsWith("invoices")) api.prochaine = null;
      if (rendu === "couper") return void requete.socket.destroy();
      reponse.writeHead(rendu[0], { "Content-Type": "application/json" }).end(rendu[0] === 204 ? undefined : JSON.stringify(rendu[1]));
    })().catch((e: unknown) => {
      console.error(e);
      reponse.writeHead(500).end();
    });
  });
  await new Promise<void>((pret) => serveur.listen(port, "127.0.0.1", pret));
  api.adresse = `http://127.0.0.1:${(serveur.address() as AddressInfo).port}`;
  api.fermer = () => {
    serveur.closeAllConnections();
    return new Promise((fini) => serveur.close(() => fini()));
  };
  return api;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href)
  void lancerFausseApi(Number(process.argv[2] ?? 3212)).then((a) => console.log(`Fausse API de facturation : ${a.adresse}`));
