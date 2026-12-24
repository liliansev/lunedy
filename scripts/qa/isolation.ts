// Tests d'isolation entre deux organismes, contre un serveur multi-organismes qui tourne (pnpm dev ou image) :
// REGISTRE_DATABASE_URL=… REGISTRE_CLE_CHIFFREMENT=… BETTER_AUTH_SECRET=… \ pnpm exec tsx --conditions=react-server
// scripts/qa/isolation.ts --a alpha --b beta [--port 3000] [--rappel] Facultatifs : STRIPE_CONNECT_WEBHOOK_SECRET
// (webhook Connect), QA_CLE_A (clé de l'API d'accès de A, en clair). N'écrit que des objets d'essai, effacés à la fin :
// une session dans la base de A, et avec --rappel un live et son rappel dans la base de B (le tour des rappels du
// serveur doit le traiter dans la minute ; l'adresse de l'administrateur de B doit finir en .invalid, sinon le test est
// sauté : aucun e-mail réel). Sortie 1 au premier échec.
import { randomBytes, randomUUID } from "node:crypto";
import { parseArgs } from "node:util";
import Stripe from "stripe";
import { prisma } from "../../lib/db";
import { avecOrganisme, OrganismeNonResolu } from "../../lib/organisme/contexte";
import { lireRegistre, type Organisme, organismesActifs } from "../../lib/organisme/registre";
import { secretOrganisme } from "../../lib/organisme/secret";
import { cleR2, urlSignee } from "../../lib/r2";

const { values: v } = parseArgs({
  options: { a: { type: "string" }, b: { type: "string" }, port: { type: "string", default: "3000" }, rappel: { type: "boolean" } },
});

let echecs = 0;
let reussis = 0;
function verifier(nom: string, ok: boolean, detail = "") {
  if (ok) reussis++;
  else echecs++;
  console.log(`${ok ? "ok    " : "ÉCHEC "} ${nom}${detail ? ` (${detail})` : ""}`);
}
const saute = (nom: string, raison: string) => console.log(`sauté  ${nom} (${raison})`);

const url = (org: Organisme | string, chemin: string) => `http://${typeof org === "string" ? org : org.hotePrincipal}:${v.port}${chemin}`;
const titre = (html: string) => html.match(/<title>([^<]*)<\/title>/)?.[1] ?? "";
const nomMarque = (org: Organisme) => (typeof org.marque.MARQUE_NOM === "string" && org.marque.MARQUE_NOM) || org.nom;

// Cookie de session Better-Auth : « jeton.signature » (HMAC-SHA256 en base64, secret de l'organisme), encodé
async function cookieSession(jeton: string, secret: string) {
  const cle = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = Buffer.from(await crypto.subtle.sign("HMAC", cle, new TextEncoder().encode(jeton))).toString("base64");
  return `better-auth.session_token=${encodeURIComponent(`${jeton}.${signature}`)}`;
}

async function main() {
  if (!v.a || !v.b) throw new Error("--a et --b (slugs de deux organismes actifs) sont obligatoires");
  await lireRegistre();
  const A = organismesActifs().find((o) => o.slug === v.a);
  const B = organismesActifs().find((o) => o.slug === v.b);
  if (!A || !B) throw new Error("organisme introuvable ou pas ACTIF");

  // 1. Hôte inconnu
  const inconnu = await fetch(url(`inconnu-${randomBytes(3).toString("hex")}.localhost`, "/connexion"), { redirect: "manual" });
  verifier("hôte inconnu refusé", inconnu.status === 404, `statut ${inconnu.status}`);

  // 2. 200 requêtes alternées, 20 à la fois : chaque réponse porte la marque de son hôte
  const attendus = [A, B].map((o) => `Connexion · ${nomMarque(o)}`);
  // Par vagues de 20 simultanées : le serveur de développement coupe des connexions au-delà
  const reponses: { attendu: string; recu: string; statut: number }[] = [];
  for (let vague = 0; vague < 200; vague += 20) {
    reponses.push(
      ...(await Promise.all(
        Array.from({ length: 20 }, async (_, k) => {
          const i = vague + k;
          const org = i % 2 ? B : A;
          const r = await fetch(url(org, "/connexion"));
          return { attendu: attendus[i % 2], recu: titre(await r.text()), statut: r.status };
        }),
      )),
    );
  }
  const croises = reponses.filter((r) => r.statut !== 200 || r.recu !== r.attendu);
  verifier(
    "200 requêtes alternées, 20 à la fois, sans croisement",
    croises.length === 0,
    croises.length ? `${croises.length} : ${croises[0].recu || croises[0].statut}` : "",
  );

  // 3. Base hors contexte : erreur, jamais une base par défaut
  let horsContexte = "aucune erreur";
  try {
    await prisma.user.count();
  } catch (erreur) {
    horsContexte = erreur instanceof OrganismeNonResolu ? "refus" : String(erreur);
  }
  verifier("base hors contexte refusée", horsContexte === "refus", horsContexte);

  // 4. Fichiers R2 : B signe ses clés, pas celles de A ni de l'installation
  const r2 = await avecOrganisme(B, async () => {
    const essai = async (cle: string) =>
      urlSignee(cle, 60).then(
        () => "signée",
        (e: unknown) => (String(e).includes("hors de l'espace") ? "refusée" : `erreur : ${String(e).slice(0, 80)}`),
      );
    return {
      sienne: await essai(cleR2("essai/fichier")),
      autre: await essai(`${process.env.R2_PREFIXE ?? ""}${A.prefixeR2}essai/fichier`),
      racine: await essai(`${process.env.R2_PREFIXE ?? ""}videos/x/master.m3u8`),
    };
  });
  if (r2.sienne.startsWith("erreur")) saute("clés R2", r2.sienne);
  else verifier("clé R2 hors préfixe refusée", r2.sienne === "signée" && r2.autre === "refusée" && r2.racine === "refusée", JSON.stringify(r2));

  // 5. Session de A : ouvre l'administration de A, rien chez B
  const jeton = randomBytes(24).toString("base64url");
  const session = await avecOrganisme(A, async () => {
    const admin = await prisma.user.findFirst({ where: { role: "ADMIN" }, select: { id: true } });
    if (!admin) return null;
    return prisma.session.create({
      data: { id: randomUUID(), token: jeton, userId: admin.id, expiresAt: new Date(Date.now() + 600_000) },
      select: { id: true },
    });
  });
  if (!session) saute("session", `aucun administrateur chez ${A.slug}`);
  else {
    try {
      // En multi, la page est rendue en flux : une redirection vers /connexion arrive aussi avec un statut 200. Seul le
      // contenu compte : la section « Liens de la barre » n'existe que pour un administrateur connecté.
      const admin = async (org: Organisme, cookie: string) => {
        const r = await fetch(url(org, "/admin/reglages"), { headers: { cookie }, redirect: "manual" });
        return r.status === 200 && (await r.text()).includes('id="reglages-liens"');
      };
      const cookieA = await cookieSession(jeton, secretOrganisme(A));
      verifier("session de A ouvre l'administration de A", await admin(A, cookieA));
      // Page introuvable rendue à la requête : à la marque de A, jamais celle de l'installation
      const introuvable = await fetch(url(A, `/admin/nexiste-pas-${randomBytes(3).toString("hex")}`), { headers: { cookie: cookieA } }).then((r) => r.text());
      const titreIntrouvable = introuvable.match(/Page introuvable · [^<"]*/)?.[0] ?? "";
      verifier("page introuvable à la marque de A", titreIntrouvable.length > 0 && !/Lunedy/i.test(introuvable), titreIntrouvable || "titre absent");
      verifier("cookie de A refusé chez B", !(await admin(B, cookieA)));
      // Même jeton signé avec le secret de B : il n'existe pas dans la base de B
      verifier("jeton de A re-signé pour B refusé", !(await admin(B, await cookieSession(jeton, secretOrganisme(B)))));
    } finally {
      await avecOrganisme(A, () => prisma.session.delete({ where: { id: session.id } }));
    }
  }

  // 6. API d'accès : la clé de A n'ouvre que A
  const cleA = process.env.QA_CLE_A?.trim();
  if (!cleA) saute("API d'accès", "QA_CLE_A absente");
  else {
    const appel = (org: Organisme) =>
      fetch(url(org, "/api/v1/acces"), { method: "POST", headers: { authorization: `Bearer ${cleA}`, "content-type": "application/json" }, body: "{}" }).then(
        (r) => r.status,
      );
    const [a, b] = [await appel(A), await appel(B)];
    verifier("clé d'API de A acceptée chez A, refusée chez B", a === 400 && b === 401, `A ${a}, B ${b}`);
  }

  // 7. Webhooks Stripe : l'ancien est fermé aux organismes du registre ; Connect vérifie la signature et ignore un compte inconnu
  const ancien = await fetch(url(B, "/api/webhooks/stripe"), { method: "POST", body: "{}" });
  verifier("ancien webhook Stripe fermé chez B", ancien.status === 404, `statut ${ancien.status}`);
  const secretConnect = process.env.STRIPE_CONNECT_WEBHOOK_SECRET?.trim();
  if (!secretConnect) saute("webhook Connect", "STRIPE_CONNECT_WEBHOOK_SECRET absente");
  else {
    const corps = JSON.stringify({
      id: `evt_qa_${randomBytes(6).toString("hex")}`,
      object: "event",
      type: "customer.subscription.updated",
      account: "acct_QAInconnu000",
      data: { object: {} },
    });
    const signature = Stripe.webhooks.generateTestHeaderString({ payload: corps, secret: secretConnect });
    const envoyer = (sig: string) =>
      fetch(url(A, "/api/webhooks/stripe-connect"), { method: "POST", headers: { "stripe-signature": sig, "content-type": "application/json" }, body: corps });
    const bon = await envoyer(signature);
    verifier("webhook Connect d'un compte inconnu ignoré", bon.status === 200 && (await bon.text()).includes("compte_inconnu"), `statut ${bon.status}`);
    const faux = await envoyer(signature.replace(/v1=[0-9a-f]{4}/, "v1=0000"));
    verifier("webhook Connect mal signé refusé", faux.status === 400, `statut ${faux.status}`);
  }

  // 8. Tâche de fond : un rappel dû chez B est envoyé par le tour du serveur dans la base de B seulement
  if (!v.rappel) saute("rappel dû", "--rappel absent");
  else {
    const id = `qa-isolation-${randomBytes(4).toString("hex")}`;
    const admin = await avecOrganisme(B, () => prisma.user.findFirst({ where: { role: "ADMIN", email: { endsWith: ".invalid" } }, select: { id: true } }));
    if (!admin) saute("rappel dû", `aucun administrateur en .invalid chez ${B.slug}`);
    else {
      await avecOrganisme(B, async () => {
        await prisma.evenement.create({
          data: { id, titre: "Live d'essai (isolation)", debut: new Date(Date.now() + 30 * 60_000), fin: new Date(Date.now() + 90 * 60_000) },
        });
        await prisma.rappelEvenement.create({ data: { evenementId: id, userId: admin.id } });
      });
      try {
        let envoye = false;
        for (let i = 0; i < 45 && !envoye; i++) {
          await new Promise((r) => setTimeout(r, 2000));
          envoye = Boolean(await avecOrganisme(B, () => prisma.rappelEvenement.findFirst({ where: { evenementId: id, envoyeLe: { not: null } } })));
        }
        const chezA = await avecOrganisme(A, () => prisma.evenement.count({ where: { id } }));
        verifier("rappel dû chez B envoyé par le tour, rien chez A", envoye && chezA === 0, envoye ? "" : "pas traité en 90 s");
      } finally {
        await avecOrganisme(B, async () => {
          await prisma.activite.deleteMany({ where: { type: "rappel.envoye", userId: admin.id, details: { path: ["evenementId"], equals: id } } });
          await prisma.evenement.delete({ where: { id } });
        });
      }
    }
  }

  console.log(`\n${reussis} réussi(s), ${echecs} en échec`);
  process.exit(echecs ? 1 : 0);
}

main().catch((erreur) => {
  console.error("[isolation] arrêt :", erreur);
  process.exit(1);
});
