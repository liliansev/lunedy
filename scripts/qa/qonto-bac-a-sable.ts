// Essai réel de l'adaptateur Qonto, dans son bac à sable (https://developers.qonto.com) et nulle part ailleurs : l'adresse
// est fixe. Hors des vérifications automatiques, il faut un accès au portail développeur.
// QONTO_BAC_A_SABLE=<jeton> QONTO_ESSAI_CLE=<identifiant:clé secrète> pnpm exec tsx scripts/qa/qonto-bac-a-sable.ts
// Crée un client et des factures fictives, puis supprime les brouillons ; la facture payée reste dans le bac à sable.
import assert from "node:assert/strict";
import { z } from "zod";
import { type Acces, appeler, type Brouillon, EchecOutil, type NatureEchec } from "../../lib/facturation/appel";
import { qonto } from "../../lib/facturation/qonto";

const jeton = process.env.QONTO_BAC_A_SABLE;
const cle = process.env.QONTO_ESSAI_CLE;
if (!jeton || !cle) {
  console.error("Réglez QONTO_BAC_A_SABLE et QONTO_ESSAI_CLE.");
  process.exit(1);
}
const acces: Acces = { base: "https://thirdparty-sandbox.staging.qonto.co", cle, entetes: { "X-Qonto-Staging-Token": jeton } };

let echecs = 0;
let reussis = 0;
async function cas(nom: string, verification: () => Promise<unknown>) {
  try {
    const detail = await verification();
    reussis++;
    console.log(`ok     ${nom}${typeof detail === "string" ? ` : ${detail}` : ""}`);
  } catch (erreur) {
    echecs++;
    console.error(`ÉCHEC  ${nom}\n       ${erreur instanceof Error ? erreur.message : String(erreur)}`);
  }
}
const echoue = (promesse: Promise<unknown>, nature: NatureEchec) => assert.rejects(promesse, (e) => e instanceof EchecOutil && e.nature === nature);
const action = (id: string, suite: string, options: Parameters<typeof appeler>[3]) =>
  appeler(z.unknown(), `${acces.base}/v2/client_invoices/${encodeURIComponent(id)}${suite}`, acces.cle, { ...options, entetes: acces.entetes });

const jour = (decalage: number) => new Date(Date.now() + decalage * 86_400_000).toISOString().slice(0, 10);
const marque = Date.now().toString();

async function lancer() {
  let iban: string | null = null;
  const brouillon = (v: Partial<Brouillon> = {}): Brouillon => ({
    reference: `lunedy-essai-${marque}`,
    objet: "Formation Exemple (Session 1)",
    date: jour(0),
    echeance: jour(30),
    debut: jour(-2),
    fin: jour(-1),
    tva: "exoneration",
    iban,
    client: {
      nom: `Atelier Exemple ${marque}`,
      email: "compta@exemple.test",
      adresse: { rue: "12 rue des Artisans", codePostal: "69003", ville: "Lyon" },
      identite: { genre: "entreprise", siret: `1${marque}` },
    },
    lignes: [{ titre: "Formation au nom bien plus long que quarante signes", detail: "Stagiaire : Camille Durand", montantCentimes: 120000 }],
    ...v,
  });
  const particulier: Brouillon["client"] = {
    ...brouillon().client,
    nom: "Camille Durand",
    email: `camille.${marque}@exemple.test`,
    identite: { genre: "particulier", userId: "u1", prenom: "Camille", nomFamille: "Durand" },
  };

  await cas("mauvaise clé refusée", () => echoue(qonto.verifier({ ...acces, cle: "inconnu-0000:essai" }), "cle"));
  await cas("compte lu, avec un IBAN", async () => {
    const compte = await qonto.verifier(acces);
    iban = compte.comptes[0]!.iban;
    assert.match(compte.compteNom, /bac à sable/);
    return `${compte.comptes.length} compte(s) en euros`;
  });
  if (!iban) return;

  let client = "";
  await cas("client créé, puis retrouvé sans doublon", async () => {
    client = await qonto.client(acces, brouillon());
    assert.equal(await qonto.client(acces, brouillon()), client);
  });
  if (!client) return;

  for (const tva of ["exoneration", "franchise", "assujetti"] as const)
    await cas(`brouillon ${tva} : créé, relu à 1 200,00 €, supprimé, puis absent`, async () => {
      const cree = await qonto.creer(acces, brouillon({ tva }), client);
      assert.equal(cree.statut, "BROUILLON");
      assert.equal(cree.montantCentimes, 120000);
      assert.deepEqual(await qonto.lire(acces, cree.externeId), cree);
      await action(cree.externeId, "", { methode: "DELETE" });
      assert.equal(await qonto.lire(acces, cree.externeId), null);
    });

  await cas("facture à un particulier", async () => {
    const b = brouillon({ client: particulier });
    const id = await qonto.client(acces, b);
    assert.equal(await qonto.client(acces, b), id);
    const cree = await qonto.creer(acces, b, id);
    assert.equal(cree.montantCentimes, 120000);
    await action(cree.externeId, "", { methode: "DELETE" });
  });

  await cas("échéance passée : refusée, avec un motif", async () => {
    await assert.rejects(qonto.creer(acces, brouillon({ echeance: jour(-30) }), client), (e) => e instanceof EchecOutil && e.nature === "refus" && !!e.detail);
  });

  await cas("facture finalisée, puis payée : statuts et numéro relus", async () => {
    const { externeId } = await qonto.creer(acces, brouillon(), client);
    await action(externeId, "/finalize", { methode: "POST" });
    const finale = await qonto.lire(acces, externeId);
    assert.equal(finale?.statut, "A_PAYER");
    assert.ok(finale.numero);
    await action(externeId, "/mark_as_paid", { corps: { paid_at: jour(0) } });
    assert.equal((await qonto.lire(acces, externeId))?.statut, "PAYEE");
  });
}

void lancer().then(() => {
  console.log(`\n${reussis} cas réussis, ${echecs} en échec`);
  process.exit(echecs > 0 ? 1 : 0);
});
