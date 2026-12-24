// Vérifications des outils de facturation (lib/facturation/) : répartition des payeurs, montants, puis les adaptateurs
// Pennylane et Qonto contre une fausse API locale. Sans base ni compte réel : `pnpm exec tsx scripts/qa/facturation.ts`.
// Sortie 1 au premier cas en échec (tous les cas sont lancés et comptés).
import assert from "node:assert/strict";
import { type Adaptateur, type Brouillon, EchecOutil, type NatureEchec } from "../../lib/facturation/appel";
import { type InscriptionAFacturer, lireAdresse, repartirPayeurs } from "../../lib/facturation/payeurs";
import { pennylane } from "../../lib/facturation/pennylane";
import { qonto } from "../../lib/facturation/qonto";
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
const envoyer = async (a: Adaptateur, acces: { base: string; cle: string }, b: Brouillon) => a.creer(acces, b, await a.client(acces, b));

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

  await cas("clé : espace refusé, Qonto demande un identifiant et une clé secrète", () => {
    const valide = (outil: string, identifiant: string, cle: string) => relierSchema.safeParse({ outil, identifiant, cle }).success;
    assert.ok(valide("PENNYLANE", "", " essai "));
    assert.ok(!valide("PENNYLANE", "", "a b"));
    assert.ok(!valide("QONTO", "", "secret"));
    assert.ok(!valide("QONTO", "essai", "essai:secret"));
    assert.ok(valide("QONTO", "essai", "secret"));
    assert.equal(cleComplete({ outil: "QONTO", identifiant: "essai", cle: "secret" }), "essai:secret");
    assert.equal(cleComplete({ outil: "PENNYLANE", identifiant: "", cle: "jeton" }), "jeton");
  });

  for (const [nom, a, cle, sansDroit] of [
    ["pennylane", pennylane, "essai", "lecture"],
    ["qonto", qonto, "essai:secret", "lecture:seule"],
  ] as const) {
    const avec = (titre: string, verification: (api: FausseApi, acces: { base: string; cle: string }) => Promise<void>) =>
      cas(`${nom} : ${titre}`, async () => {
        const api = await lancerFausseApi();
        try {
          await verification(api, { base: `${api.adresse}/${nom}`, cle });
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
      assert.equal(api.factures[0]![nom === "qonto" ? "status" : "draft"], nom === "qonto" ? "draft" : true);
    });

    await avec("client déjà saisi par l'organisme sous son SIREN : retrouvé, laissé tel quel", async (api, acces) => {
      const connu = { id: nom === "qonto" ? "connu" : 7, name: "ATELIER", reg_no: "123456789", tax_identification_number: "123456789" };
      api.clients.push(connu);
      assert.equal(await a.client(acces, brouillon()), String(connu.id));
      assert.equal(api.clients.length, 1);
    });

    await avec("particulier : client créé une seule fois", async (api, acces) => {
      const b = brouillon({ client: eleve() });
      assert.equal(await a.client(acces, b), await a.client(acces, b));
      assert.equal(api.clients.length, 1);
    });

    await avec("TVA à 20 % : le TTC retombe juste, au centime près chez Qonto", async (_, acces) => {
      for (const montantCentimes of [120000, 99999, 100001, 1]) {
        const f = await envoyer(a, acces, brouillon({ tva: "assujetti", lignes: [{ titre: "Formation", detail: "Stagiaire", montantCentimes }] }));
        assert.ok(Math.abs(f.montantCentimes - montantCentimes) <= (nom === "qonto" ? 1 : 0), `${montantCentimes} rendu ${f.montantCentimes}`);
      }
    });

    await avec("franchise : motif d'exonération envoyé", async (api, acces) => {
      await envoyer(a, acces, brouillon({ tva: "franchise" }));
      assert.match(JSON.stringify(api.factures[0]), nom === "qonto" ? /S293B/ : /293 B/);
    });

    await avec("états : à payer avec son numéro, payée, annulée, supprimée", async (api, acces) => {
      const f = await envoyer(a, acces, brouillon());
      const facture = api.factures[0]!;
      Object.assign(facture, { draft: false, status: nom === "qonto" ? "unpaid" : "upcoming", number: "F-1", invoice_number: "F-1" });
      assert.deepEqual(await a.lire(acces, f.externeId), { ...f, statut: "A_PAYER", numero: "F-1" });
      Object.assign(facture, { status: "paid", paid: true });
      assert.equal((await a.lire(acces, f.externeId))?.statut, "PAYEE");
      Object.assign(facture, { status: nom === "qonto" ? "canceled" : "cancelled" });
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
      if (nom === "qonto") assert.equal(retrouvee, undefined);
      else assert.equal(retrouvee?.statut, "BROUILLON");
    });
  }

  await cas("serveur injoignable : incertain", async () => {
    await echoue(pennylane.verifier({ base: "http://127.0.0.1:9", cle: "essai" }), "incertain");
  });
}

void lancer().then(() => {
  console.log(`\n${reussis} cas réussis, ${echecs} en échec`);
  process.exit(echecs > 0 ? 1 : 0);
});
