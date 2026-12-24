import "server-only";
import { addDays, format, parseISO } from "date-fns";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { adresseSansEnvoi } from "@/lib/email";
import { env } from "@/lib/env";
import { abby } from "@/lib/facturation/abby";
import { type Acces, type Adaptateur, type Brouillon, EchecOutil, type FactureLue } from "@/lib/facturation/appel";
import { ouvrir, sceller } from "@/lib/facturation/coffre";
import { type CompteBancaire, FICHES, JOURS_ECHEANCE, type Outil } from "@/lib/facturation/outils";
import { type Payeur, repartirPayeurs } from "@/lib/facturation/payeurs";
import { pennylane } from "@/lib/facturation/pennylane";
import { qonto } from "@/lib/facturation/qonto";
import { sellsy } from "@/lib/facturation/sellsy";
import { partiesParis } from "@/lib/heure-paris";
import { lireReglagesQualiopi } from "@/lib/qualiopi/organisme";
import { FINE, INSECABLE } from "@/lib/typographie";
import { comptesSchema } from "@/lib/validations/facturation";

// Facturation : Lunedy n'émet ni devis ni facture. Il crée des brouillons dans l'outil que l'organisme a relié, puis en
// relit l'état. Numérotation, mentions, envoi et transmission électronique restent à l'outil.

const ADAPTATEURS: Record<Outil, { adaptateur: Adaptateur; base: string; jeton?: string }> = {
  PENNYLANE: { adaptateur: pennylane, base: "https://app.pennylane.com/api/external/v2" },
  QONTO: { adaptateur: qonto, base: "https://thirdparty.qonto.com" },
  ABBY: { adaptateur: abby, base: "https://api.abby.fr" },
  SELLSY: { adaptateur: sellsy, base: "https://api.sellsy.com/v2", jeton: "https://login.sellsy.com/oauth2/access-tokens" },
};

function accesA(outil: Outil, cle: string): Acces {
  // Fausse API des essais locaux, sur la machine seulement (lib/env.ts refuse toute autre adresse)
  if (env.FACTURATION_API_ESSAI) {
    const base = `${env.FACTURATION_API_ESSAI}/${outil.toLowerCase()}`;
    return { base, cle, jeton: `${base}/jeton` };
  }
  if (outil === "QONTO" && env.QONTO_BAC_A_SABLE)
    return { base: "https://thirdparty-sandbox.staging.qonto.co", cle, entetes: { "X-Qonto-Staging-Token": env.QONTO_BAC_A_SABLE } };
  const { base, jeton } = ADAPTATEURS[outil];
  return { base, cle, jeton };
}

type Issue<T = null> = { ok: true; donnees: T } | { ok: false; erreur: string };
const refus = (erreur: string) => ({ ok: false as const, erreur });

function expliquer(erreur: unknown, outil: Outil): string {
  const { nom, droits, identifiant } = FICHES[outil];
  if (!(erreur instanceof EchecOutil)) {
    console.error("[facturation] erreur imprévue", erreur);
    return "L’action n’a pas abouti. Réessayez dans un instant.";
  }
  console.error(`[facturation] ${nom} : ${erreur.message}`);
  if (erreur.nature === "droit" && droits) return `Il manque des droits chez ${nom}${FINE}: ${droits}. Ajoutez-les, puis réessayez.`;
  if (erreur.nature === "cle" || erreur.nature === "droit")
    return identifiant
      ? `${nom} refuse ces identifiants. Vérifiez-les ou créez-en d’autres, puis reliez de nouveau le compte.`
      : `${nom} refuse cette clé. Vérifiez-la ou créez-en une autre, puis reliez de nouveau le compte.`;
  if (erreur.nature === "debit") return `${nom} reçoit trop de demandes. Réessayez dans une minute.`;
  if (erreur.nature === "incertain" || erreur.nature === "muet") return `${nom} ne répond pas. Réessayez dans un instant.`;
  return erreur.detail ? `${nom} a refusé la demande${FINE}: ${erreur.detail}` : `${nom} a refusé la demande.`;
}

// ---------- Compte relié ----------

export type ConnexionLue = { outil: Outil; compteId: string; compteNom: string; comptes: CompteBancaire[]; iban: string | null; relieeLe: Date };

export async function lireConnexion(): Promise<ConnexionLue | null> {
  const c = await prisma.connexionFacturation.findUnique({
    where: { id: "unique" },
    select: { outil: true, compteId: true, compteNom: true, comptes: true, iban: true, relieeLe: true },
  });
  return c && { ...c, comptes: comptesSchema.catch([]).parse(c.comptes ?? []) };
}

type Liaison = { outil: Outil; compteId: string; iban: string | null; adaptateur: Adaptateur; acces: Acces };

async function liaison(): Promise<Issue<Liaison>> {
  const c = await prisma.connexionFacturation.findUnique({ where: { id: "unique" } });
  if (!c) return refus("Aucun outil de facturation n’est relié. Reliez-le dans Réglages, onglet Facturation.");
  const cle = ouvrir(c.cle, c.outil);
  if (!cle) return refus("La clé enregistrée ne se lit plus. Reliez de nouveau le compte dans Réglages, onglet Facturation.");
  return {
    ok: true,
    donnees: { outil: c.outil, compteId: c.compteId, iban: c.iban, adaptateur: ADAPTATEURS[c.outil].adaptateur, acces: accesA(c.outil, cle) },
  };
}

// Sellsy ne nomme pas son compte (l'identifiant est celui de l'accès) : un nouvel accès qui relit une facture déjà
// suivie ouvre le même compte, et en garde l'identifiant.
async function compteConnu(outil: Outil, acces: Acces, compteId: string): Promise<string> {
  if (outil !== "SELLSY") return compteId;
  const suivies = await prisma.factureExterne.findMany({
    where: { outil, externeId: { not: null } },
    orderBy: { createdAt: "desc" },
    take: 5,
    select: { compteId: true, externeId: true, montantCentimes: true },
  });
  for (const f of suivies) {
    if (f.compteId === compteId) return compteId;
    const lue = await sellsy.lire(acces, f.externeId!).catch(() => null);
    if (lue?.montantCentimes === f.montantCentimes) return f.compteId;
  }
  return compteId;
}

// La clé n'est gardée qu'après une lecture réussie du compte
export async function relier(outil: Outil, cle: string): Promise<Issue<{ compteNom: string }>> {
  try {
    const acces = accesA(outil, cle);
    const compte = await ADAPTATEURS[outil].adaptateur.verifier(acces);
    const donnees = {
      outil,
      cle: sceller(cle, outil),
      compteId: await compteConnu(outil, acces, compte.compteId),
      compteNom: compte.compteNom,
      comptes: compte.comptes,
      iban: compte.comptes[0]?.iban ?? null,
      relieeLe: new Date(),
    };
    await prisma.connexionFacturation.upsert({ where: { id: "unique" }, create: donnees, update: donnees });
    return { ok: true, donnees: { compteNom: compte.compteNom } };
  } catch (erreur) {
    return refus(expliquer(erreur, outil));
  }
}

export async function choisirIban(iban: string): Promise<boolean> {
  const c = await lireConnexion();
  if (!c?.comptes.some((x) => x.iban === iban)) return false;
  return (await prisma.connexionFacturation.updateMany({ where: { id: "unique", compteId: c.compteId }, data: { iban } })).count > 0;
}

// Le suivi des factures déjà créées reste ; il se relira si le même compte est relié de nouveau
export async function delier() {
  await prisma.connexionFacturation.deleteMany({ where: { id: "unique" } });
}

// ---------- Factures d'une session ----------

export type FactureSuivie = Awaited<ReturnType<typeof lireFactures>>[number];

async function lireFactures(sessionId: string) {
  return prisma.factureExterne.findMany({
    where: { sessionId },
    orderBy: { createdAt: "asc" },
    include: { lignes: { select: { inscriptionId: true, inscription: { select: { user: { select: { name: true } } } } } } },
  });
}

async function payeursDe(sessionId: string) {
  const inscriptions = await prisma.inscription.findMany({
    where: { sessionId, ligneFacture: null },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      statut: true,
      financement: true,
      numeroDossier: true,
      entreprise: true,
      entrepriseSiret: true,
      entrepriseAdresse: true,
      entrepriseContact: true,
      tarifCentimes: true,
      user: { select: { id: true, name: true, email: true, adressePostale: true } },
    },
  });
  return repartirPayeurs(inscriptions);
}

export async function facturationSession(sessionId: string) {
  const [connexion, factures, repartition, { organisme }] = await Promise.all([
    lireConnexion(),
    lireFactures(sessionId),
    payeursDe(sessionId),
    lireReglagesQualiopi(),
  ]);
  return { connexion, factures, ...repartition, tva: organisme.mentionTva ?? null };
}

const jourFr = (iso: string) => iso.split("-").reverse().join("/");

function preparer(
  p: Payeur,
  s: { nom: string; debut: Date; fin: Date; formation: { titre: string } },
  tva: Brouillon["tva"],
): Omit<Brouillon, "reference" | "iban"> {
  const date = partiesParis(new Date()).jour;
  const debut = partiesParis(s.debut).jour;
  const fin = partiesParis(s.fin).jour;
  const titre = `Formation ${s.formation.titre}`;
  const periode = debut === fin ? `Le ${jourFr(debut)}` : `Du ${jourFr(debut)} au ${jourFr(fin)}`;
  const { identite } = p;
  if (!p.adresse || (identite.genre === "entreprise" && !identite.siret)) throw new Error("payeur incomplet");
  return {
    objet: `${titre} (${s.nom})`,
    date,
    echeance: format(addDays(parseISO(date), JOURS_ECHEANCE), "yyyy-MM-dd"),
    debut,
    fin,
    tva,
    client: {
      nom: p.nom,
      email: p.email && !adresseSansEnvoi(p.email) ? p.email : null,
      adresse: p.adresse,
      identite: identite.genre === "entreprise" ? { genre: "entreprise", siret: identite.siret! } : identite,
    },
    lignes: p.lignes.map((l) => ({
      titre,
      detail: [`Stagiaire : ${l.stagiaire}`, periode, l.numeroDossier ? `Dossier ${l.numeroDossier}` : null].filter(Boolean).join("\n"),
      montantCentimes: l.montantCentimes,
    })),
  };
}

const appliquer = (f: FactureLue) => ({ externeId: f.externeId, numero: f.numero, statut: f.statut, montantCentimes: f.montantCentimes, luLe: new Date() });

// La facture est d'abord réservée en base (une inscription ne se facture qu'une fois), puis créée chez l'outil. Refus
// clair : la réservation part. Pas de réponse : elle reste « À vérifier », car le brouillon existe peut-être.
export async function creerBrouillon(sessionId: string, clePayeur: string, totalAttendu: number): Promise<Issue<{ nom: string; ecart: number }>> {
  const l = await liaison();
  if (!l.ok) return l;
  const { outil, adaptateur, acces, compteId, iban } = l.donnees;
  const { nom } = FICHES[outil];
  const [session, { payeurs }, { organisme }] = await Promise.all([
    prisma.sessionFormation.findUnique({ where: { id: sessionId }, select: { nom: true, debut: true, fin: true, formation: { select: { titre: true } } } }),
    payeursDe(sessionId),
    lireReglagesQualiopi(),
  ]);
  const payeur = payeurs.find((p) => p.cle === clePayeur);
  if (!session || !payeur) return refus("Ce payeur a changé ou est déjà facturé. Rechargez la page.");
  if (payeur.manques.length) return refus(`Il manque${INSECABLE}: ${payeur.manques.join(", ")}.`);
  if (payeur.totalCentimes !== totalAttendu) return refus("Le montant a changé depuis l’ouverture de la page. Rechargez-la, puis vérifiez.");
  if (!organisme.mentionTva) return refus("Choisissez d’abord votre mention de TVA dans Réglages, onglet Organisme.");
  if (outil === "QONTO" && !iban) return refus("Choisissez le compte qui reçoit les virements dans Réglages, onglet Facturation.");
  const contenu = preparer(payeur, session, organisme.mentionTva);

  let id: string;
  try {
    const f = await prisma.factureExterne.create({
      data: {
        sessionId,
        outil,
        compteId,
        payeur: payeur.nom,
        montantCentimes: payeur.totalCentimes,
        lignes: { create: payeur.lignes.map((x) => ({ inscriptionId: x.inscriptionId })) },
      },
      select: { id: true },
    });
    id = f.id;
  } catch (erreur) {
    if (erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === "P2002") return refus("Un brouillon vient d’être créé pour ce payeur.");
    throw erreur;
  }

  const brouillon: Brouillon = { ...contenu, iban, reference: `lunedy-${id}` };
  let etape: "client" | "facture" = "client";
  let facture: FactureLue;
  try {
    const clientId = await adaptateur.client(acces, brouillon);
    etape = "facture";
    facture = await adaptateur.creer(acces, brouillon, clientId);
  } catch (erreur) {
    const incertain = etape === "facture" && !(erreur instanceof EchecOutil && erreur.nature !== "incertain");
    if (!incertain) await prisma.factureExterne.deleteMany({ where: { id } });
    const raison = expliquer(erreur, outil);
    const suite = FICHES[outil].retrouvable ? "Actualisez pour retrouver ce brouillon." : `Vérifiez vos brouillons chez ${nom} avant de recommencer.`;
    return refus(incertain ? `${nom} n’a pas confirmé. ${suite}` : raison);
  }
  await prisma.factureExterne.updateMany({ where: { id }, data: appliquer(facture) });
  return { ok: true, donnees: { nom, ecart: facture.montantCentimes - payeur.totalCentimes } };
}

// Délai pendant lequel une création peut encore être en cours (huit appels de 15 s au plus après la réservation, et de la marge)
const EN_COURS_MS = 3 * 60_000;

export async function actualiserFactures(sessionId: string): Promise<Issue<{ retirees: number; aVerifier: number }>> {
  const l = await liaison();
  if (!l.ok) return l;
  const { outil, adaptateur, acces, compteId } = l.donnees;
  const factures = await prisma.factureExterne.findMany({ where: { sessionId, outil, compteId } });
  let retirees = 0;
  let aVerifier = 0;
  try {
    // L'une après l'autre : les outils limitent le débit
    for (const f of factures) {
      const lue = f.externeId ? await adaptateur.lire(acces, f.externeId) : await adaptateur.retrouver(acces, `lunedy-${f.id}`);
      if (lue) await prisma.factureExterne.updateMany({ where: { id: f.id }, data: appliquer(lue) });
      else if (lue === null && (f.externeId || Date.now() - f.createdAt.getTime() > EN_COURS_MS))
        retirees += (await prisma.factureExterne.deleteMany({ where: { id: f.id } })).count;
      else aVerifier++;
    }
    return { ok: true, donnees: { retirees, aVerifier } };
  } catch (erreur) {
    return refus(expliquer(erreur, outil));
  }
}

// Retire du suivi une facture jamais confirmée, ou créée avec un autre compte que celui relié aujourd'hui. Rien ne change chez l'outil.
export async function oublierFacture(id: string): Promise<Issue> {
  const [f, c] = await Promise.all([prisma.factureExterne.findUnique({ where: { id } }), lireConnexion()]);
  if (!f) return refus("Cette facture n’est plus suivie. Rechargez la page.");
  const relisible = f.statut !== "A_VERIFIER" && c?.outil === f.outil && c.compteId === f.compteId;
  if (relisible) return refus(`Supprimez ou annulez d’abord cette facture chez ${FICHES[f.outil].nom}, puis actualisez.`);
  if (f.statut !== "A_VERIFIER" && !c) return refus(`Reliez d’abord votre compte ${FICHES[f.outil].nom}.`);
  if (f.statut === "A_VERIFIER" && Date.now() - f.createdAt.getTime() < EN_COURS_MS)
    return refus("La création est peut-être encore en cours. Réessayez dans trois minutes.");
  await prisma.factureExterne.deleteMany({ where: { id } });
  return { ok: true, donnees: null };
}
