import "server-only";
import { Prisma } from "@/generated/prisma/client";
import {
  type ContenuAttestation,
  contenuAttestation,
  empreinteDe,
  nouveauCode,
  resteAFaire,
  type Saisie,
  type TypeAttestation,
  attestationsPossibles,
} from "@/lib/attestations/contenu";
import { pdfAttestationEleve } from "@/lib/attestations/pdf";
import { type FormationEleve, formationsDeLEleve } from "@/lib/catalogue";
import { lireProfil } from "@/lib/compte";
import { prisma } from "@/lib/db";
import { debutAccesFormation } from "@/lib/ouverture";
import { urlApp } from "@/lib/organisme/contexte";
import { lireReglagesQualiopi } from "@/lib/qualiopi/organisme";
import { typographie } from "@/lib/typographie";

export type Edition = { ok: true; buffer: Buffer; fichier: string } | { ok: false; statut: number; message: string };

const refus = (statut: number, message: string): Edition => ({ ok: false, statut, message });

// Tient la place du numéro sur une attestation d'aperçu : jamais enregistré, ne passe pas la vérification publique
const CODE_APERCU = "APERÇU";

// Entreprise et adresse postale du profil de l'élève (« Mon compte »), imprimées sur ses attestations
async function profilImprime(userId: string): Promise<Saisie> {
  const { societe, adresse } = await lireProfil(userId);
  return { societe, adresse };
}

// Édite l'attestation demandée par l'élève, ou rend celle qui a déjà ce contenu (même numéro, même date). `apercu` :
// pour l'admin qui regarde l'espace d'un élève, le même PDF marqué « aperçu », sans numéro, ni enregistrement, ni trace
// sur la fiche.
export async function editerAttestation(args: { userId: string; nom: string; formationId: string; type: TypeAttestation; apercu?: boolean }): Promise<Edition> {
  const { userId, formationId, type, apercu = false } = args;
  const [formations, { organisme }, saisie] = await Promise.all([formationsDeLEleve(userId), lireReglagesQualiopi(), profilImprime(userId)]);
  const formation = formations.find((f) => f.id === formationId);
  if (!formation) return refus(404, "Formation introuvable.");
  const possibles = attestationsPossibles(formation);
  if (type === "INSCRIPTION" && !possibles.inscription)
    return refus(403, "Votre accès à cette formation est terminé : l’attestation d’inscription n’est plus disponible.");
  if (type === "FIN" && !possibles.fin) return refus(403, "L’attestation de fin de formation sera disponible une fois toutes les leçons terminées.");
  if (!organisme.raisonSociale) return refus(409, "Les attestations ne sont pas encore disponibles. Écrivez-nous, nous vous en enverrons une.");

  // Début du plus ancien accès non retiré aux groupes qui ouvrent la formation (comme l'ouverture des modules)
  const tags = await prisma.tag.findMany({
    where: { formations: { some: { id: formationId } } },
    select: { acces: { where: { userId, retireLe: null }, select: { debut: true } } },
  });
  const inscriptionLe = debutAccesFormation(tags) ?? (await premierAcces(userId, formationId));
  if (!inscriptionLe) return refus(404, "Formation introuvable.");

  const contenu = await contenuAttestation({ ...args, saisie, formation, inscriptionLe, organisme });
  if (apercu) return { ok: true, ...(await pdfAttestationEleve({ contenu, code: CODE_APERCU, emiseLe: new Date(), origine: urlApp(), apercu: true })) };
  const empreinte = empreinteDe(contenu);
  const attestation = await trouverOuCreer({ userId, formationId, type, empreinte, contenu });
  if (!attestation) return refus(429, "Vous avez édité beaucoup d’attestations aujourd’hui. Réessayez demain, ou écrivez-nous.");
  const { buffer, fichier } = await pdfAttestationEleve({ contenu, code: attestation.code, emiseLe: attestation.emiseLe, origine: urlApp() });
  return { ok: true, buffer, fichier };
}

// Accès retirés compris : une formation terminée dont l'accès a pris fin garde sa date d'inscription
async function premierAcces(userId: string, formationId: string) {
  const a = await prisma.acces.findFirst({
    where: { userId, tag: { formations: { some: { id: formationId } } } },
    orderBy: { debut: "asc" },
    select: { debut: true },
  });
  return a?.debut ?? null;
}

async function trouverOuCreer(args: { userId: string; formationId: string; type: TypeAttestation; empreinte: string; contenu: ContenuAttestation }) {
  const { userId, formationId, type, empreinte, contenu } = args;
  const cle = { userId_formationId_type_empreinte: { userId, formationId, type, empreinte } };
  const existante = await prisma.attestationEleve.findUnique({ where: cle, select: { code: true, emiseLe: true } });
  if (existante) return existante;
  // Une nouvelle version à chaque changement de saisie : au plus 30 par jour, pour qu'une boucle ne remplisse pas la table
  const recentes = await prisma.attestationEleve.count({ where: { userId, emiseLe: { gt: new Date(Date.now() - 86_400_000) } } });
  if (recentes >= 30) return null;
  // Un numéro déjà pris (une chance sur 10¹⁵) ou un double clic : on relit, puis on réessaie avec un autre numéro
  for (let essai = 0; essai < 3; essai++) {
    try {
      return await prisma.$transaction(async (tx) => {
        const creee = await tx.attestationEleve.create({
          data: { code: nouveauCode(), type, userId, formationId, empreinte, contenu: contenu as unknown as Prisma.InputJsonValue },
          select: { code: true, emiseLe: true },
        });
        await tx.activite.create({
          data: { userId, type: "attestation.emise", details: { type, formation: contenu.formation.titre, code: creee.code } },
        });
        return creee;
      });
    } catch (erreur) {
      if (!(erreur instanceof Prisma.PrismaClientKnownRequestError) || erreur.code !== "P2002") throw erreur;
      const doublon = await prisma.attestationEleve.findUnique({ where: cle, select: { code: true, emiseLe: true } });
      if (doublon) return doublon;
    }
  }
  throw new Error("Numéro d’attestation introuvable après trois essais.");
}

// Page publique de vérification (/attestations/<code>) : ce qu'il faut pour reconnaître l'attestation, sans adresse,
// société ni montant.
export async function attestationPublique(code: string) {
  const a = await prisma.attestationEleve.findUnique({ where: { code }, select: { type: true, emiseLe: true, contenu: true } });
  if (!a) return null;
  const c = a.contenu as unknown as ContenuAttestation;
  return {
    type: a.type,
    emiseLe: a.emiseLe,
    nom: c.eleve.nom,
    formation: c.formation.titre,
    inscriptionLe: new Date(c.inscriptionLe),
    finLe: c.fin ? new Date(c.fin.le) : null,
    organisme: c.organisme.raisonSociale,
  };
}

// Ce que l'onglet « Attestations » de Mon compte propose pour un type d'attestation d'une formation : - editer :
// l'élève peut l'éditer (règles d'attestationsPossibles) ; une édition au contenu inchangé redonne la même attestation
// (même numéro, même date), `editeeLe` dit la dernière ; - garder : il ne peut plus l'éditer (accès terminé ou retiré,
// leçons ajoutées depuis sa fin de formation, formation retirée du catalogue), mais il en a édité une : elle reste
// téléchargeable telle qu'elle a été éditée (contenu figé, même numéro), comme une facture ; - attendre : l'attestation
// de fin, tant que la formation n'est pas finie (ce qui reste à faire).
export type EtatAttestation =
  | { mode: "editer"; editeeLe: Date | null }
  | { mode: "garder"; code: string; editeeLe: Date }
  | { mode: "attendre"; reste: string | null };

export type AttestationsDeFormation = {
  formationId: string;
  titre: string;
  // Null : la formation n'est plus en ligne, il ne reste que ses attestations éditées
  formation: FormationEleve | null;
  inscription: EtatAttestation | null;
  fin: EtatAttestation | null;
};

// Une ligne par formation qui a une attestation à éditer ou déjà éditée : celles que l'élève suit ou a suivies (accès
// terminé compris), puis celles qui ne sont plus en ligne mais dont il garde des attestations.
export async function attestationsDuCompte(userId: string): Promise<AttestationsDeFormation[]> {
  const [formations, emises] = await Promise.all([
    formationsDeLEleve(userId),
    prisma.attestationEleve.findMany({
      where: { userId },
      orderBy: { emiseLe: "desc" },
      select: { code: true, type: true, formationId: true, emiseLe: true, formation: { select: { titre: true } } },
    }),
  ]);
  const derniere = (formationId: string, type: TypeAttestation) => emises.find((a) => a.formationId === formationId && a.type === type) ?? null;
  const etat = (possible: boolean, emise: ReturnType<typeof derniere>): EtatAttestation | null =>
    possible ? { mode: "editer", editeeLe: emise?.emiseLe ?? null } : emise ? { mode: "garder", code: emise.code, editeeLe: emise.emiseLe } : null;

  const lignes = formations
    .map((f): AttestationsDeFormation => {
      const possibles = attestationsPossibles(f);
      const fin: EtatAttestation | null =
        etat(possibles.fin, derniere(f.id, "FIN")) ?? (f.acces.etat !== "termine" ? { mode: "attendre", reste: resteAFaire(f.restantes) } : null);
      return { formationId: f.id, titre: f.titre, formation: f, inscription: etat(possibles.inscription, derniere(f.id, "INSCRIPTION")), fin };
    })
    .filter((l) => l.inscription || l.fin);

  const vues = new Set(formations.map((f) => f.id));
  const horsLigne = new Map<string, AttestationsDeFormation>();
  for (const a of emises) {
    if (vues.has(a.formationId)) continue;
    const ligne = horsLigne.get(a.formationId) ?? {
      formationId: a.formationId,
      titre: typographie(a.formation.titre),
      formation: null,
      inscription: null,
      fin: null,
    };
    const cle = a.type === "FIN" ? "fin" : "inscription";
    ligne[cle] ??= { mode: "garder", code: a.code, editeeLe: a.emiseLe };
    horsLigne.set(a.formationId, ligne);
  }
  return [...lignes, ...horsLigne.values()];
}

// Une attestation déjà éditée, telle qu'elle l'a été (contenu figé, numéro et date d'origine), pour son titulaire seul.
// Un contenu d'avant le modèle actuel (version 1, quelques heures le 2026-12-10) ne se réimprime pas.
export async function attestationEnregistree(userId: string, code: string): Promise<Edition> {
  const a = await prisma.attestationEleve.findFirst({ where: { code, userId }, select: { code: true, emiseLe: true, contenu: true } });
  if (!a) return refus(404, "Attestation introuvable.");
  const contenu = a.contenu as unknown as ContenuAttestation;
  if (contenu?.version !== 2) return refus(409, "Cette attestation ne peut plus être téléchargée. Écrivez-nous, nous vous en enverrons une copie.");
  const { buffer, fichier } = await pdfAttestationEleve({ contenu, code: a.code, emiseLe: a.emiseLe, origine: urlApp() });
  return { ok: true, buffer, fichier };
}
