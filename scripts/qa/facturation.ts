// Vérifications des outils de facturation (lib/facturation/) : répartition des payeurs, montants, puis les adaptateurs
// de chaque outil contre une fausse API locale. Sans base ni compte réel : `pnpm exec tsx scripts/qa/facturation.ts`.
// Sortie 1 au premier cas en échec (tous les cas sont lancés et comptés).
import assert from "node:assert/strict";
import { abby } from "../../lib/facturation/abby";
import { type Acces, type Adaptateur, type Brouillon, EchecOutil, type NatureEchec } from "../../lib/facturation/appel";
import { type InscriptionAFacturer, lireAdresse, repartirPayeurs } from "../../lib/facturation/payeurs";
import { FICHES, type Outil, OUTILS_PROPOSES } from "../../lib/facturation/outils";
import { pennylane } from "../../lib/facturation/pennylane";
import { qonto } from "../../lib/facturation/qonto";
import { choisirTaxe, sellsy } from "../../lib/facturation/sellsy";
import { cleComplete, relierSchema } from "../../lib/validations/facturation";
import { type FausseApi, lancerFausseApi } from "./fausse-facturation";

let echecs = 0;
let reussis = 0;
async function cas(nom: string, verification: () => void | Promise<void>) {
  try {
    await verification();
    reussis++;
    console.log(`ok     ${nom}`);
  } catch (erreur) {
    echecs++;
    console.error(`ÉCHEC  ${nom}\n       ${erreur instanceof Error ? erreur.message : String(erreur)}`);
  }
}
const echoue = (promesse: Promise<unknown>, nature: NatureEchec) => assert.rejects(promesse, (e) => e instanceof EchecOutil && e.nature === nature);

let n = 0;
const inscrit = (v: Partial<InscriptionAFacturer> = {}, nom = "Camille Durand"): InscriptionAFacturer => {
  n++;
  return {
    id: `i${n}`,
    statut: "EN_COURS",
    financement: "ENTREPRISE",
    numeroDossier: null,
    entreprise: "Atelier Exemple",
    entrepriseSiret: "12345678901234",
    entrepriseAdresse: "12 rue des Artisans, 69003 Lyon",
    entrepriseContact: "Alix Martin, compta@exemple.test, 04 00 00 00 00",
    tarifCentimes: 120000,
    ...v,
    user: { id: `u${n}`, name: nom, email: `u${n}@exemple.test`, adressePostale: "3 place du Marché\n44000 Nantes", ...v.user },
  };
};

const brouillon = (v: Partial<Brouillon> = {}): Brouillon => ({
  reference: "lunedy-f1",
  objet: "Formation Exemple (Session 1)",
  date: "2027-01-05",
  echeance: "2027-02-04",
  debut: "2027-01-04",
  fin: "2027-01-05",
  tva: "exoneration",
  iban: "FR7600000000000000000000001",
  client: {
    nom: "Atelier Exemple",
    email: "compta@exemple.test",
    adresse: { rue: "12 rue des Artisans", codePostal: "69003", ville: "Lyon" },
    identite: { genre: "entreprise", siret: "12345678901234" },
  },
  lignes: [{ titre: "Formation au nom bien plus long que quarante signes", detail: "Stagiaire : Camille Durand", montantCentimes: 120000 }],
  ...v,
});
const eleve = (): Brouillon["client"] => ({
  ...brouillon().client,
  nom: "Camille Durand",
  identite: { genre: "particulier", userId: "u1", prenom: "Camille", nomFamille: "Durand" },
});
const envoyer = async (a: Adaptateur, acces: Acces, b: Brouillon) => a.creer(acces, b, await a.client(acces, b));

async function lancer() {
  await cas("adresse : une ligne, plusieurs lignes, France, sans code postal, autre pays", () => {
    const lyon = { rue: "12 rue des Artisans", codePostal: "69003", ville: "Lyon" };
    assert.deepEqual(lireAdresse("12 rue des Artisans, 69003 Lyon"), lyon);
    assert.deepEqual(lireAdresse("12 rue des Artisans\n69003 Lyon\nFrance"), lyon);
    assert.deepEqual(lireAdresse("Bât. B, 12500 route de Lyon, 69003 Lyon"), { ...lyon, rue: "Bât. B, 12500 route de Lyon" });
    assert.equal(lireAdresse("12 rue des Artisans, Lyon"), null);
    assert.equal(lireAdresse("69003 Lyon"), null);
    assert.equal(lireAdresse("1 rue Haute, 10115 Berlin, Allemagne"), null);
    assert.equal(lireAdresse(null), null);
  });

  await cas("payeurs : une facture par entreprise, une par particulier, OPCO à part", () => {
    const { payeurs } = repartirPayeurs([
      inscrit(),
      inscrit({ tarifCentimes: 90000 }),
      inscrit({ financement: "OPCO" }),
      inscrit({ financement: "PERSONNEL" }),
      inscrit({ financement: "PERSONNEL" }),
    ]);
    assert.deepEqual(
      payeurs.map((p) => [p.identite.genre, p.opco, p.lignes.length, p.totalCentimes, p.manques.length]),
      [
        ["entreprise", false, 2, 210000, 0],
        ["entreprise", true, 1, 120000, 0],
        ["particulier", false, 1, 120000, 0],
        ["particulier", false, 1, 120000, 0],
      ],
    );
    assert.equal(payeurs[0]!.email, "compta@exemple.test");
  });

  await cas("payeurs : CPF, France Travail, autre, abandon et tarif nul restent dehors", () => {
    const { payeurs, ailleurs } = repartirPayeurs([
      inscrit({ financement: "CPF" }),
      inscrit({ financement: "FRANCE_TRAVAIL" }),
      inscrit({ financement: "AUTRE" }),
      inscrit({ statut: "ABANDON" }),
      inscrit({ tarifCentimes: 0 }),
    ]);
    assert.equal(payeurs.length, 0);
    assert.equal(ailleurs.length, 5);
  });

  await cas("payeurs : ce qui manque est nommé, deux entreprises sans nom ne se mélangent pas", () => {
    const vide = { entreprise: null, entrepriseSiret: null, entrepriseAdresse: null, tarifCentimes: null };
    const { payeurs } = repartirPayeurs([inscrit(vide), inscrit(vide), inscrit({ financement: "PERSONNEL" }, "Camille")]);
    assert.equal(payeurs.length, 3);
    assert.deepEqual(payeurs[0]!.manques, ["tarif", "raison sociale", "SIRET", "adresse avec code postal"]);
    assert.deepEqual(payeurs[2]!.manques, ["nom de famille"]);
  });

  // Un outil de plus à l'écran : l'essayer d'abord sur un compte de test chez lui, puis changer cette ligne
  await cas("outils proposés : seulement ceux essayés chez l'éditeur", () => assert.deepEqual([...OUTILS_PROPOSES], ["QONTO"]));

  await cas("clé : espace refusé, Qonto et Sellsy demandent un identifiant et une clé secrète", () => {
    const valide = (outil: string, identifiant: string, cle: string) => relierSchema.safeParse({ outil, identifiant, cle }).success;
    assert.ok(valide("PENNYLANE", "", " essai "));
    assert.ok(!valide("PENNYLANE", "", "a b"));
    assert.ok(!valide("QONTO", "", "secret"));
    assert.ok(!valide("QONTO", "essai", "essai:secret"));
    assert.ok(valide("QONTO", "essai", "secret"));
    assert.ok(valide("SELLSY", "essai", "secret"));
    assert.ok(!valide("SELLSY", "", "secret"));
    assert.ok(valide("ABBY", "", "suk_essai"));
    assert.equal(cleComplete({ outil: "QONTO", identifiant: "essai", cle: "secret" }), "essai:secret");
    assert.equal(cleComplete({ outil: "PENNYLANE", identifiant: "", cle: "jeton" }), "jeton");
  });

  await cas("Sellsy : le bon taux de TVA, ou aucun plutôt qu'un mauvais", () => {
    const t = (id: number, rate: number, v: object = {}) => ({ id, rate, category: rate ? "S" : "E", ...v });
    const franchise = t(3, 0, { label: "Franchise en base" });
    assert.deepEqual(choisirTaxe([t(1, 10), t(2, 20)], "assujetti"), { id: 2, mention: false });
    assert.equal(choisirTaxe([t(2, 20, { is_active: false }), t(4, 20, { is_einvoicing_compliant: false })], "assujetti"), null);
    assert.deepEqual(choisirTaxe([franchise, t(4, 0, { vatex: "VATEX-EU-132-1I" })], "exoneration"), { id: 4, mention: false });
    assert.deepEqual(choisirTaxe([franchise, t(5, 0, { label: "Sans TVA" })], "exoneration"), { id: 5, mention: true });
    assert.equal(choisirTaxe([franchise, t(6, 0, { category: "K", label: "Intracom" })], "exoneration"), null);
    assert.equal(choisirTaxe([t(7, 0, { label: "A" }), t(8, 0, { label: "B" })], "franchise"), null);
  });

  // `etats` : à payer, payée, annulée, comme l'outil les rend ; `ecart` : centimes perdus par un prix hors taxes à deux décimales
  const numero = { number: "F-1", invoice_number: "F-1" };
  const OUTILS: {
    nom: string;
    a: Adaptateur;
    cle: string;
    sansDroit: string;
    ecart: number;
    brouillon: object;
    franchise: RegExp;
    connu: Record<string, unknown>;
    etats: [object, object, object];
  }[] = [
    {
      nom: "pennylane",
      a: pennylane,
      cle: "essai",
      sansDroit: "lecture",
      ecart: 0,
      brouillon: { draft: true },
      franchise: /293 B/,
      connu: { id: 7, reg_no: "123456789" },
      etats: [{ draft: false, status: "upcoming" }, { status: "paid", paid: true }, { status: "cancelled" }],
    },
    {
      nom: "qonto",
      a: qonto,
      cle: "essai:secret",
      sansDroit: "lecture:seule",
      ecart: 1,
      brouillon: { status: "draft" },
      franchise: /S293B/,
      connu: { id: "connu", tax_identification_number: "123456789" },
      etats: [{ status: "unpaid" }, { status: "paid" }, { status: "canceled" }],
    },
    {
      nom: "abby",
      a: abby,
      cle: "essai",
      sansDroit: "lecture",
      ecart: 1,
      brouillon: { state: "draft", title: "Formation Exemple (Session 1)", vatMention: "cibs_education_continuing_training" },
      franchise: /cibs_franchise_in_base/,
      connu: { id: "connu", siret: "123 456 789" },
      etats: [{ state: "finalized" }, { state: "paid" }, { state: "finalized", canceledAt: 1 }],
    },
    {
      nom: "sellsy",
      a: sellsy,
      cle: "essai:secret",
      sansDroit: "lecture:seule",
      ecart: 1,
      brouillon: { status: "draft", service_dates: { start: "2027-01-04", end: "2027-01-05" } },
      franchise: /"tax_id":4/,
      connu: { id: 7, legal_france: { siren: "123456789" }, invoicing_address_id: 1 },
      etats: [{ status: "late" }, { status: "paid" }, { status: "cancelled" }],
    },
  ];

  for (const { nom, a, cle, sansDroit, ecart, ...attendu } of OUTILS) {
    const avec = (titre: string, verification: (api: FausseApi, acces: Acces) => Promise<void>) =>
      cas(`${nom} : ${titre}`, async () => {
        const api = await lancerFausseApi();
        try {
          await verification(api, { base: `${api.adresse}/${nom}`, jeton: `${api.adresse}/${nom}/jeton`, cle });
        } finally {
          await api.fermer();
        }
      });

    await avec("compte vérifié, clé fausse et droits manquants distingués", async (_, acces) => {
      const compte = await a.verifier(acces);
      assert.match(compte.compteNom, /Organisme d’essai/);
      assert.deepEqual(
        compte.comptes.map((c) => c.nom),
        nom === "qonto" ? ["Compte principal", "Réserve"] : [],
      );
      await echoue(a.verifier({ ...acces, cle: "fausse:cle" }), "cle");
      await echoue(a.verifier({ ...acces, cle: sansDroit }), "droit");
    });

    await avec("brouillon créé, client réutilisé, relu", async (api, acces) => {
      const f = await envoyer(a, acces, brouillon());
      assert.equal(f.statut, "BROUILLON");
      assert.equal(f.montantCentimes, 120000);
      await envoyer(a, acces, brouillon({ reference: "lunedy-f2" }));
      assert.equal(api.clients.length, 1);
      assert.match(JSON.stringify(api.factures[0]), /plus long que quarante signes/);
      assert.deepEqual(await a.lire(acces, f.externeId), f);
      assert.deepEqual({ ...api.factures[0], ...attendu.brouillon }, api.factures[0]);
    });

    await avec("client déjà saisi par l'organisme sous son SIREN : retrouvé, laissé tel quel", async (api, acces) => {
      api.clients.push({ name: "ATELIER EXEMPLE", ...attendu.connu });
      const avant = structuredClone(api.clients);
      assert.match(await a.client(acces, brouillon()), new RegExp(`(^|:)${String(attendu.connu.id)}$`));
      assert.deepEqual(api.clients, avant);
      assert.equal(api.clients.length, 1);
    });

    await avec("particulier : client créé une seule fois", async (api, acces) => {
      const b = brouillon({ client: eleve() });
      assert.equal(await a.client(acces, b), await a.client(acces, b));
      assert.equal(api.clients.length, 1);
    });

    await avec(`TVA à 20 % : ${ecart ? "le TTC retombe juste, au centime près" : "le TTC retombe juste"}`, async (_, acces) => {
      for (const montantCentimes of [120000, 99999, 100001, 1]) {
        const f = await envoyer(a, acces, brouillon({ tva: "assujetti", lignes: [{ titre: "Formation", detail: "Stagiaire", montantCentimes }] }));
        assert.ok(Math.abs(f.montantCentimes - montantCentimes) <= ecart, `${montantCentimes} rendu ${f.montantCentimes}`);
      }
    });

    await avec("franchise : motif d'exonération envoyé", async (api, acces) => {
      await envoyer(a, acces, brouillon({ tva: "franchise" }));
      assert.match(JSON.stringify(api.factures[0]), attendu.franchise);
    });

    await avec("états : à payer avec son numéro, payée, annulée, supprimée", async (api, acces) => {
      const f = await envoyer(a, acces, brouillon());
      const facture = api.factures[0]!;
      const [aPayer, payee, annulee] = attendu.etats;
      Object.assign(facture, numero, aPayer);
      assert.deepEqual(await a.lire(acces, f.externeId), { ...f, statut: "A_PAYER", numero: "F-1" });
      Object.assign(facture, payee);
      assert.equal((await a.lire(acces, f.externeId))?.statut, "PAYEE");
      Object.assign(facture, annulee);
      assert.equal(await a.lire(acces, f.externeId), null);
      api.factures.length = 0;
      assert.equal(await a.lire(acces, f.externeId), null);
    });

    await avec("refus net et réponse perdue ne se confondent pas", async (api, acces) => {
      const id = await a.client(acces, brouillon());
      api.prochaine = "refus";
      await echoue(a.creer(acces, brouillon(), id), "refus");
      assert.equal(api.factures.length, 0);
      api.prochaine = "perdue";
      await echoue(a.creer(acces, brouillon(), id), "incertain");
      const retrouvee = await a.retrouver(acces, "lunedy-f1");
      assert.equal(retrouvee?.statut, FICHES[nom.toUpperCase() as Outil].retrouvable ? "BROUILLON" : undefined);
    });
  }

  const essayer = async (nom: string, cle: string, verification: (api: FausseApi, acces: Acces) => Promise<void>) => {
    const api = await lancerFausseApi();
    await verification(api, { base: `${api.adresse}/${nom}`, jeton: `${api.adresse}/${nom}/jeton`, cle }).finally(api.fermer);
  };

  await cas("Abby : un brouillon à moitié rempli est retiré, ou reste à vérifier s'il résiste", () =>
    essayer("abby", "essai", async (api, acces) => {
      const id = await abby.client(acces, brouillon());
      api.prochaine = "etape";
      await echoue(abby.creer(acces, brouillon(), id), "muet");
      assert.equal(api.factures.length, 0);
      api.prochaine = "bloquee";
      await echoue(abby.creer(acces, brouillon(), id), "incertain");
      assert.equal(api.factures.length, 1);
    }),
  );

  await cas("refus : le message de l'outil arrive jusqu'à l'écran", async () => {
    const attendus = [
      ["abby", abby, "essai", /ne comprend pas l’API/],
      ["sellsy", sellsy, "essai:secret", /Demande invalide\. Échéance passée\./],
      ["pennylane", pennylane, "essai", /Invalid deadline/],
      ["qonto", qonto, "essai:secret", /Automatic numbering/],
    ] as const;
    for (const [nom, a, cle, message] of attendus)
      await essayer(nom, cle, async (api, acces) => {
        const id = await a.client(acces, brouillon());
        api.prochaine = "refus";
        await assert.rejects(a.creer(acces, brouillon(), id), (e) => e instanceof EchecOutil && message.test(e.detail ?? ""));
      });
  });

  await cas("Sellsy : adresse posée sur un client resté sans adresse, un seul jeton par opération", () =>
    essayer("sellsy", "essai:secret", async (api, acces) => {
      api.clients.push({ id: 7, name: "Atelier Exemple", legal_france: { siret: "12345678901234" }, invoicing_address_id: null });
      await envoyer(sellsy, acces, brouillon({ debut: "2027-01-05" }));
      assert.equal(api.clients.length, 1);
      assert.equal((api.clients[0]!.adresse as { city: string }).city, "Lyon");
      assert.ok(!("service_dates" in api.factures[0]!));
      assert.equal(api.appels.filter((x) => x.endsWith("/jeton")).length, 1);
    }),
  );

  await cas("Qonto : le bac à sable reçoit son en-tête et se lit dans le nom du compte", () =>
    essayer("qonto", "essai:secret", async (_, acces) => {
      const compte = await qonto.verifier({ ...acces, entetes: { "X-Qonto-Staging-Token": "essai" } });
      assert.match(compte.compteNom, /bac à sable/);
    }),
  );

  await cas("serveur injoignable : incertain", async () => {
    await echoue(pennylane.verifier({ base: "http://127.0.0.1:9", cle: "essai" }), "incertain");
    await echoue(sellsy.verifier({ base: "http://127.0.0.1:9", jeton: "http://127.0.0.1:9", cle: "essai:secret" }), "muet");
  });
}

void lancer().then(() => {
  console.log(`\n${reussis} cas réussis, ${echecs} en échec`);
  process.exit(echecs > 0 ? 1 : 0);
});
