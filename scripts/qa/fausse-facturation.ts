// Fausse API de Pennylane (/pennylane) et de Qonto (/qonto), en mémoire : les seuls points d'accès que Lunedy appelle, avec
// les champs obligatoires de leur documentation. Aucune donnée réelle, aucun appel extérieur. Sert à scripts/qa/facturation.ts
// et aux essais à la main : `pnpm exec tsx scripts/qa/fausse-facturation.ts [port]`, puis FACTURATION_API_ESSAI=http://127.0.0.1:3212
// dans .env.local. Clés acceptées : « essai » (Pennylane) et « essai:secret » (Qonto) ; « lecture » n'a pas les droits.
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { pathToFileURL } from "node:url";

type Objet = Record<string, unknown>;
export type FausseApi = {
  adresse: string;
  clients: Objet[];
  factures: Objet[];
  appels: string[];
  // Prochaine création de facture : « perdue » la crée puis coupe la connexion, « refus » la refuse
  prochaine: "perdue" | "refus" | null;
  fermer: () => Promise<void>;
};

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

  const pennylane = (methode: string, chemin: string, url: URL, corps: Objet): [number, unknown] | "couper" => {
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

  const qonto = (methode: string, chemin: string, url: URL, corps: Objet): [number, unknown] | "couper" => {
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

  const serveur = createServer((requete, reponse) => {
    void (async () => {
      const url = new URL(requete.url ?? "/", "http://127.0.0.1");
      const [, outil, chemin = "/"] = /^\/(pennylane|qonto)(\/.*)$/.exec(url.pathname) ?? [];
      const methode = requete.method ?? "GET";
      const corps = await lireCorps(requete);
      api.appels.push(`${methode} ${url.pathname}`);
      const attendue = outil === "pennylane" ? "Bearer essai" : "essai:secret";
      const cle = requete.headers.authorization;
      const rendu: [number, unknown] | "couper" =
        cle === (outil === "pennylane" ? "Bearer lecture" : "lecture:seule") && chemin !== "/me"
          ? [403, { error: "Missing scope", status: 403 }]
          : cle !== attendue && !cle?.includes("lecture")
            ? [401, { error: "Unauthorized", status: 401 }]
            : (outil === "pennylane" ? pennylane : qonto)(methode, chemin, url, corps);
      if (methode === "POST" && chemin.endsWith("invoices")) api.prochaine = null;
      if (rendu === "couper") return void requete.socket.destroy();
      reponse.writeHead(rendu[0], { "Content-Type": "application/json" }).end(JSON.stringify(rendu[1]));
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
