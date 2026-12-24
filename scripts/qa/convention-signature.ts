// Vérifications de la signature en ligne des conventions : jeton du lien, empreintes, saisies refusées. Sans base ni
// serveur : `pnpm exec tsx --conditions=react-server scripts/qa/convention-signature.ts`. Sortie 1 si un cas échoue.
import assert from "node:assert/strict";
import { conventionDuJeton, jetonConvention } from "../../lib/qualiopi/lien-convention";
import { empreinteSignature } from "../../lib/qualiopi/signature-convention-regles";
import { demanderSignatureSchema, signerConventionSchema } from "../../lib/validations/qualiopi";

let echecs = 0;
let reussis = 0;
function cas(nom: string, verification: () => void) {
  try {
    verification();
    reussis += 1;
    console.log(`ok      ${nom}`);
  } catch (erreur) {
    echecs += 1;
    console.error(`ÉCHEC   ${nom}\n`, erreur);
  }
}

const TRACE = JSON.stringify([]);
const signature = {
  role: "client" as const,
  originalEmpreinte: "a".repeat(64),
  nom: "Camille Exemple",
  qualite: null,
  email: "camille@exemple.invalid",
  trace: TRACE,
  le: new Date("2026-12-24T10:00:00Z"),
  ip: "192.0.2.1",
  userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
};

cas("le jeton rend sa demande, et elle seule", () => {
  const jeton = jetonConvention("demande1");
  assert.equal(conventionDuJeton(jeton), "demande1");
  assert.equal(conventionDuJeton(jeton.replace("demande1", "demande2")), null);
  assert.equal(conventionDuJeton(`demande1-${"0".repeat(32)}`), null);
  assert.equal(conventionDuJeton("demande1"), null);
});

cas("l'empreinte d'une signature change avec chacun de ses éléments", () => {
  const reference = empreinteSignature(signature);
  assert.equal(empreinteSignature({ ...signature }), reference);
  const variantes = [
    { role: "organisme" as const },
    { originalEmpreinte: "b".repeat(64) },
    { nom: "Camille Autre" },
    { qualite: "gérante" },
    { email: "autre@exemple.invalid" },
    { trace: "[1]" },
    { le: new Date("2026-12-24T10:00:01Z") },
    { ip: null },
    { userAgent: null },
  ];
  const vues = new Set(variantes.map((v) => empreinteSignature({ ...signature, ...v })));
  assert.equal(vues.size, variantes.length);
  assert.ok(!vues.has(reference));
});

cas("sans accord coché, sans nom ou avec une adresse fausse : refusé", () => {
  const demande = { jeton: "x", nom: "Camille", qualite: "", trace: "" };
  assert.ok(signerConventionSchema.safeParse(demande).error?.issues.some((i) => i.path[0] === "accord"));
  assert.ok(!demanderSignatureSchema.safeParse({ inscriptionId: "i", nom: " ", qualite: "", email: "a@exemple.fr" }).success);
  assert.ok(!demanderSignatureSchema.safeParse({ inscriptionId: "i", nom: "Camille", qualite: "", email: "camille" }).success);
});

console.log(`\n${reussis} réussis, ${echecs} en échec`);
process.exit(echecs ? 1 : 0);
